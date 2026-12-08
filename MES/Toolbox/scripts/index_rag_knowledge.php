<?php
// Toolbox/scripts/index_rag_knowledge.php
// CLI indexer: chunks factory SOP/engineering docs and embeds them with Ollama bge-m3:567m (1024-dim).

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    fwrite(STDERR, "CLI only\n");
    exit(1);
}

require_once __DIR__ . '/../public/config.php';
require_once __DIR__ . '/../public/api/ai/ragHelper.php';

// Fallback env loader if running from repo where .env sits in Toolbox/.env instead of Toolbox/public/.env
if (!getenv('OLLAMA_BASE_URL') && is_file(__DIR__ . '/../.env')) {
    foreach (file(__DIR__ . '/../.env', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        $t = trim($line);
        if ($t === '' || str_starts_with($t, '#') || strpos($line, '=') === false) continue;
        [$k, $v] = explode('=', $line, 2);
        if (!getenv(trim($k))) putenv(trim($k) . '=' . trim($v));
    }
}

$cfg = getOllamaConfig();
if ($cfg['base_url'] === '') {
    fwrite(STDERR, "Missing OLLAMA_BASE_URL\n");
    exit(1);
}

$rootDir = realpath(__DIR__ . '/../..') ?: (__DIR__ . '/../..');
$toolboxDir = realpath(__DIR__ . '/..') ?: (__DIR__ . '/..');
$sources = [
    ['path' => $rootDir . '/docs/paint-shop/PAINT_SHOP_ENGINEERING_MANUAL.md', 'label' => 'docs/paint-shop/PAINT_SHOP_ENGINEERING_MANUAL.md'],
    ['path' => $rootDir . '/docs/blueprint/MES_SYSTEM_BLUEPRINT.md', 'label' => 'docs/blueprint/MES_SYSTEM_BLUEPRINT.md'],
    ['path' => $rootDir . '/docs/architecture_map.md', 'label' => 'docs/architecture_map.md'],
    ['path' => $rootDir . '/ARCHITECTURE.md', 'label' => 'ARCHITECTURE.md'],
    ['path' => $rootDir . '/ROADMAP.md', 'label' => 'ROADMAP.md'],
];

$corpusFiles = glob($toolboxDir . '/docs/rag_corpus/*.md') ?: [];
sort($corpusFiles, SORT_STRING);
foreach ($corpusFiles as $cf) {
    $sources[] = ['path' => $cf, 'label' => 'rag_corpus/' . basename($cf)];
}

$auditHandbook = $toolboxDir . '/docs/AUDIT_COMPLIANCE_HANDBOOK.md';
if (is_file($auditHandbook)) {
    $sources[] = ['path' => $auditHandbook, 'label' => 'docs/AUDIT_COMPLIANCE_HANDBOOK.md'];
}

$summaryDirs = glob($toolboxDir . '/docs/learningHub/*_summaries', GLOB_ONLYDIR) ?: [];
sort($summaryDirs, SORT_STRING);
foreach ($summaryDirs as $sDir) {
    $folderName = basename($sDir);
    $mdFiles = glob($sDir . '/*.md') ?: [];
    sort($mdFiles, SORT_STRING);
    foreach ($mdFiles as $mf) {
        $sources[] = ['path' => $mf, 'label' => 'learningHub/' . $folderName . '/' . basename($mf)];
    }
}

/**
 * Splits a markdown file into heading-aware chunks (~700-1100 chars).
 *
 * @return array<int,array{id:string,source:string,section:string,content:string}>
 */
function chunkMarkdownFile(string $filePath, string $label): array {
    $raw = (string)file_get_contents($filePath);
    $lines = preg_split('/\R/u', $raw) ?: [];
    $sections = [];
    $currentSection = 'Overview';
    $buffer = [];

    foreach ($lines as $line) {
        if (preg_match('/^#{1,3}\s+(.+)$/u', $line, $m)) {
            if (!empty($buffer)) {
                $sections[] = ['section' => $currentSection, 'text' => trim(implode("\n", $buffer))];
                $buffer = [];
            }
            $currentSection = trim($m[1]);
        } else {
            $buffer[] = $line;
        }
    }
    if (!empty($buffer)) {
        $sections[] = ['section' => $currentSection, 'text' => trim(implode("\n", $buffer))];
    }

    $chunks = [];
    $idx = 0;
    foreach ($sections as $sec) {
        $txt = $sec['text'];
        if (mb_strlen($txt) < 40) continue;
        $headerPrefix = "หัวข้อ: {$sec['section']}\n";
        $paragraphs = preg_split('/\n{2,}/u', $txt) ?: [$txt];
        $acc = '';
        $prevTail = '';
        foreach ($paragraphs as $para) {
            $para = trim($para);
            if ($para === '') continue;
            // Keep markdown tables with their header rows if a single table is long
            if (mb_strlen($para) > 1100 && str_contains($para, "\n|")) {
                if ($acc !== '') {
                    $idx++;
                    $chunks[] = [
                        'id' => md5($label) . '_' . $idx,
                        'source' => $label,
                        'section' => $sec['section'],
                        'content' => $headerPrefix . $acc,
                    ];
                    $prevTail = mb_substr($acc, -120);
                    $acc = '';
                }
                $tblLines = explode("\n", $para);
                $tblHeader = implode("\n", array_slice($tblLines, 0, 2));
                $tblBuf = $tblHeader;
                for ($ti = 2; $ti < count($tblLines); $ti++) {
                    if (mb_strlen($tblBuf) + mb_strlen($tblLines[$ti]) > 1050 && $tblBuf !== $tblHeader) {
                        $idx++;
                        $chunks[] = [
                            'id' => md5($label) . '_' . $idx,
                            'source' => $label,
                            'section' => $sec['section'],
                            'content' => $headerPrefix . $tblBuf,
                        ];
                        $tblBuf = $tblHeader . "\n" . $tblLines[$ti];
                    } else {
                        $tblBuf .= "\n" . $tblLines[$ti];
                    }
                }
                if ($tblBuf !== $tblHeader) {
                    $idx++;
                    $chunks[] = [
                        'id' => md5($label) . '_' . $idx,
                        'source' => $label,
                        'section' => $sec['section'],
                        'content' => $headerPrefix . $tblBuf,
                    ];
                    $prevTail = mb_substr($tblBuf, -120);
                }
                continue;
            }
            if (mb_strlen($acc) + mb_strlen($para) > 1050 && $acc !== '') {
                $idx++;
                $chunks[] = [
                    'id' => md5($label) . '_' . $idx,
                    'source' => $label,
                    'section' => $sec['section'],
                    'content' => $headerPrefix . $acc,
                ];
                $prevTail = mb_substr($acc, -120);
                $acc = $prevTail !== '' ? ($prevTail . "\n" . $para) : $para;
            } else {
                $acc = $acc === '' ? $para : ($acc . "\n\n" . $para);
            }
        }
        if ($acc !== '') {
            $idx++;
            $chunks[] = [
                'id' => md5($label) . '_' . $idx,
                'source' => $label,
                'section' => $sec['section'],
                'content' => $headerPrefix . $acc,
            ];
        }
    }
    return $chunks;
}

$allChunks = [];
$sourceMeta = [];
foreach ($sources as $src) {
    if (!is_file($src['path'])) {
        echo "SKIP missing: {$src['label']}\n";
        continue;
    }
    $c = chunkMarkdownFile($src['path'], $src['label']);
    echo "CHUNKED {$src['label']}: " . count($c) . " chunks\n";
    $sourceMeta[] = ['source' => $src['label'], 'chunks' => count($c)];
    $allChunks = array_merge($allChunks, $c);
}

$batchSize = 10;
$total = count($allChunks);
for ($i = 0; $i < $total; $i += $batchSize) {
    $slice = array_slice($allChunks, $i, $batchSize);
    $inputs = array_map(
        static fn(array $c): string => "[{$c['section']}]\n{$c['content']}",
        $slice
    );
    $emb = ['ok' => false, 'error' => 'unknown'];
    for ($attempt = 1; $attempt <= 3; $attempt++) {
        $emb = callOllamaEmbed($inputs, $cfg['embed_model'], $cfg['base_url']);
        if (!empty($emb['ok'])) {
            break;
        }
        if ($attempt < 3) {
            sleep($attempt * 2);
        }
    }
    if (!$emb['ok']) {
        fwrite(STDERR, "Embed batch {$i} failed: " . ($emb['error'] ?? 'unknown') . "\n");
        exit(1);
    }
    foreach ($slice as $j => $_) {
        $allChunks[$i + $j]['embedding'] = array_map(
            static fn($v): float => round((float)$v, 4),
            $emb['embeddings'][$j]
        );
    }
    echo "EMBEDDED " . min($i + $batchSize, $total) . " / {$total}\n";
}

$outPath = getRagIndexPath();
$outDir = dirname($outPath);
if (!is_dir($outDir)) {
    mkdir($outDir, 0775, true);
}

$payload = [
    'generated_at' => date('c'),
    'embed_model' => $cfg['embed_model'],
    'embed_dim' => $cfg['embed_dim'],
    'sources' => $sourceMeta,
    'chunks' => $allChunks,
];
file_put_contents($outPath, json_encode($payload, JSON_UNESCAPED_UNICODE));
echo "SAVED RAG INDEX: {$outPath} (" . filesize($outPath) . " bytes, {$total} chunks)\n";
