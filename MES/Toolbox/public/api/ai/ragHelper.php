<?php
// Toolbox/public/api/ai/ragHelper.php
// Local RAG Vector Search helper powered by Ollama bge-m3:567m (1024-dim L2-normalized embeddings).

declare(strict_types=1);

/**
 * Reads Ollama & RAG configuration from environment variables.
 *
 * @return array{provider:string,base_url:string,chat_model:string,embed_model:string,embed_dim:int,allow_gemini_fallback:bool}
 */
function getOllamaConfig(): array {
    $baseUrl = rtrim(trim((string)(getenv('OLLAMA_BASE_URL') ?: '')), '/');
    $provider = strtolower(trim((string)(getenv('AI_PROVIDER') ?: ($baseUrl !== '' ? 'ollama' : 'gemini'))));
    return [
        'provider' => $provider,
        'base_url' => $baseUrl,
        'chat_model' => trim((string)(getenv('OLLAMA_CHAT_MODEL') ?: 'qwen3.5:4b')),
        'embed_model' => trim((string)(getenv('OLLAMA_EMBED_MODEL') ?: 'bge-m3:567m')),
        'embed_dim' => max(1, (int)(getenv('EMBED_DIM') ?: 1024)),
        'allow_gemini_fallback' => strtolower(trim((string)(getenv('OLLAMA_ALLOW_GEMINI_FALLBACK') ?: 'false'))) === 'true',
    ];
}

/**
 * Returns absolute path to the precomputed 1024-dim factory knowledge vector index.
 */
function getRagIndexPath(): string {
    return __DIR__ . '/data/factory_knowledge_1024.json';
}

/**
 * Normalizes a vector to unit L2 length for fast dot-product cosine similarity.
 *
 * @param array<int,float|int> $vec
 * @return array<int,float>
 */
function normalizeVector(array $vec): array {
    $sumSq = 0.0;
    foreach ($vec as $v) {
        $f = (float)$v;
        $sumSq += $f * $f;
    }
    $norm = sqrt($sumSq);
    if ($norm <= 1e-12) {
        return array_map('floatval', $vec);
    }
    $out = [];
    foreach ($vec as $v) {
        $out[] = round((float)$v / $norm, 6);
    }
    return $out;
}

/**
 * Computes dot product of two equal-length vectors.
 *
 * @param array<int,float> $a
 * @param array<int,float> $b
 */
function dotProduct(array $a, array $b): float {
    $len = min(count($a), count($b));
    $sum = 0.0;
    for ($i = 0; $i < $len; $i++) {
        $sum += (float)$a[$i] * (float)$b[$i];
    }
    return $sum;
}

/**
 * Calls Ollama /api/embed to generate embeddings for one or more texts.
 *
 * @param array<int,string> $inputs
 * @return array{ok:bool,embeddings:array<int,array<int,float>>,error:?string}
 */
function callOllamaEmbed(array $inputs, ?string $model = null, ?string $baseUrl = null): array {
    $cfg = getOllamaConfig();
    $url = rtrim($baseUrl ?? $cfg['base_url'], '/');
    $embedModel = $model ?? $cfg['embed_model'];
    $expectedDim = $cfg['embed_dim'];

    if ($url === '') {
        return ['ok' => false, 'embeddings' => [], 'error' => 'ไม่ได้ตั้งค่า OLLAMA_BASE_URL'];
    }
    if (empty($inputs)) {
        return ['ok' => true, 'embeddings' => [], 'error' => null];
    }

    $payload = [
        'model' => $embedModel,
        'input' => count($inputs) === 1 ? $inputs[0] : array_values($inputs),
    ];

    $handle = curl_init($url . '/api/embed');
    curl_setopt_array($handle, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json; charset=utf-8'],
        CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE),
        CURLOPT_TIMEOUT => 30,
        CURLOPT_CONNECTTIMEOUT => 5,
    ]);
    $body = curl_exec($handle);
    $httpCode = (int)curl_getinfo($handle, CURLINFO_HTTP_CODE);
    $curlError = curl_error($handle);
    curl_close($handle);

    if ($httpCode !== 200 || !is_string($body)) {
        return [
            'ok' => false,
            'embeddings' => [],
            'error' => 'Ollama embed error HTTP ' . $httpCode . ($curlError !== '' ? ': ' . $curlError : ''),
        ];
    }

    $decoded = json_decode($body, true);
    $rawEmbeddings = $decoded['embeddings'] ?? [];
    if (!is_array($rawEmbeddings) || count($rawEmbeddings) !== count($inputs)) {
        return ['ok' => false, 'embeddings' => [], 'error' => 'รูปแบบข้อมูล Embedding จาก Ollama ไม่ถูกต้อง'];
    }

    $normalized = [];
    foreach ($rawEmbeddings as $vec) {
        if (!is_array($vec) || count($vec) !== $expectedDim) {
            return [
                'ok' => false,
                'embeddings' => [],
                'error' => 'มิติ Embedding ไม่ตรงกับ EMBED_DIM (' . $expectedDim . ')',
            ];
        }
        $normalized[] = normalizeVector($vec);
    }

    return ['ok' => true, 'embeddings' => $normalized, 'error' => null];
}

/**
 * Extracts lightweight search tokens (Thai/English words & numbers) for hybrid lexical boost.
 *
 * @return array<int,string>
 */
function extractRagKeywords(string $text): array {
    $lower = mb_strtolower($text, 'UTF-8');
    preg_match_all('/[a-z0-9]{2,}|[ก-๙]{2,}/u', $lower, $matches);
    $tokens = array_values(array_unique($matches[0] ?? []));
    $stop = ['คือ', 'เท่าไร', 'เท่าไหร่', 'อะไร', 'อย่างไร', 'และ', 'หรือ', 'ของ', 'ใน', 'ที่', 'มี', 'ได้', 'ให้', 'จาก', 'ตาม', 'การ', 'ความ', 'เป็น', 'ประมาณ'];
    return array_values(array_filter($tokens, static fn(string $t): bool => !in_array($t, $stop, true)));
}

/**
 * Searches the local 1024-dim factory knowledge vector index using hybrid semantic + lexical similarity.
 *
 * @return array<string,mixed>
 */
function searchFactoryKnowledge(string $query, int $topK = 5, float $minScore = 0.25, ?string $sourceFilter = null): array {
    $query = trim($query);
    if ($query === '') {
        return ['ok' => false, 'results' => [], 'error' => 'กรุณาระบุคำค้นหา'];
    }

    $indexPath = getRagIndexPath();
    if (!is_file($indexPath)) {
        return ['ok' => false, 'results' => [], 'error' => 'ยังไม่มีไฟล์ดัชนี RAG (factory_knowledge_1024.json)'];
    }

    $indexData = json_decode((string)file_get_contents($indexPath), true);
    $chunks = $indexData['chunks'] ?? [];
    if (!is_array($chunks) || empty($chunks)) {
        return ['ok' => false, 'results' => [], 'error' => 'ไฟล์ดัชนี RAG ว่างเปล่า'];
    }

    $embedRes = callOllamaEmbed([$query]);
    if (!$embedRes['ok'] || empty($embedRes['embeddings'][0])) {
        return ['ok' => false, 'results' => [], 'error' => $embedRes['error'] ?? 'สร้างเวกเตอร์คำค้นไม่สำเร็จ'];
    }
    $queryVec = $embedRes['embeddings'][0];
    $keywords = extractRagKeywords($query);
    $kwCount = count($keywords);

    $scored = [];
    foreach ($chunks as $chunk) {
        if (!is_array($chunk) || empty($chunk['embedding']) || !is_array($chunk['embedding'])) {
            continue;
        }
        $src = (string)($chunk['source'] ?? '');
        if ($sourceFilter !== null && $sourceFilter !== '' && $sourceFilter !== 'ALL' && stripos($src, $sourceFilter) === false) {
            continue;
        }
        $vecScore = dotProduct($queryVec, $chunk['embedding']);
        $lexicalBonus = 0.0;
        if ($kwCount > 0) {
            $haystack = mb_strtolower(((string)($chunk['section'] ?? '')) . ' ' . ((string)($chunk['content'] ?? '')), 'UTF-8');
            $hits = 0;
            foreach ($keywords as $kw) {
                if (mb_strpos($haystack, $kw) !== false) {
                    $hits++;
                }
            }
            $lexicalBonus = ($hits / $kwCount);
        }
        $hybridScore = (0.85 * $vecScore) + (0.15 * $lexicalBonus);
        if ($hybridScore < $minScore) {
            continue;
        }
        $scored[] = [
            'id' => (string)($chunk['id'] ?? ''),
            'source' => $src,
            'section' => (string)($chunk['section'] ?? ''),
            'score' => round($hybridScore, 4),
            'vector_score' => round($vecScore, 4),
            'content' => (string)($chunk['content'] ?? ''),
        ];
    }

    usort($scored, static fn(array $a, array $b): int => $b['score'] <=> $a['score']);
    $topK = max(1, min(10, $topK));
    $results = array_slice($scored, 0, $topK);

    return [
        'ok' => true,
        'query' => $query,
        'embed_model' => (string)($indexData['embed_model'] ?? 'bge-m3:567m'),
        'embed_dim' => (int)($indexData['embed_dim'] ?? 1024),
        'total_indexed_chunks' => count($chunks),
        'results' => $results,
    ];
}
