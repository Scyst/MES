<?php
// Toolbox/public/api/ai/knowledgeCenterApi.php
// Phase B: AI Knowledge Center — Self-Service Document Upload + DLP Pre-Scan + Admin HITL Approval & Incremental RAG Indexing
// Security: Authenticated users can upload to PENDING_REVIEW staging; ONLY admin/creator can approve/index/reject/deactivate.

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
date_default_timezone_set('Asia/Bangkok');

require_once __DIR__ . '/../../config.php';
require_once __DIR__ . '/../../utils/check_auth.php';
require_once __DIR__ . '/../../utils/logger.php';
require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/ragHelper.php';

const KC_MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
const KC_MAX_MARKDOWN_CHARS = 250000;
const KC_ALLOWED_EXTS = ['md', 'txt', 'csv', 'docx', 'xlsx', 'pdf', 'png', 'jpg', 'jpeg', 'webp'];
const KC_ALLOWED_CATEGORIES = ['SOP_WI', 'QA_ISO', 'PAINT_SHOP', 'PE_MAINTENANCE', 'SAFETY_ENV', 'EXECUTIVE', 'GENERAL'];
const KC_ALLOWED_SCOPES = ['ALL_STAFF', 'ENGINEER_QA', 'EXEC_ONLY'];

function kcRespond(int $code, bool $success, $data, string $message): void {
    http_response_code($code);
    echo json_encode(['success' => $success, 'data' => $data, 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function kcRequireCsrf(): void {
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if ($_SERVER['REQUEST_METHOD'] !== 'POST' || empty($_SESSION['csrf_token']) || !hash_equals($_SESSION['csrf_token'], $token)) {
        kcRespond(403, false, null, 'CSRF Token Validation Failed.');
    }
}

function kcEnsureStagingDirs(): array {
    $base = __DIR__ . '/data/staging';
    $rawDir = $base . '/raw';
    $mdDir = $base . '/md';
    foreach ([$base, $rawDir, $mdDir] as $dir) {
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
    }
    return ['raw' => $rawDir, 'md' => $mdDir];
}

/**
 * Scans extracted text for potential PDPA, secret credentials, or sensitive commercial markers.
 *
 * @return array<int,array{code:string,severity:string,label:string,count:int}>
 */
function runDlpPreScan(string $text): array {
    $warnings = [];

    // 1. Thai National ID (13 digits with optional dashes)
    if (preg_match_all('/(?<!\d)\d{1}-?\d{4}-?\d{5}-?\d{2}-?\d{1}(?!\d)/', $text, $m) && count($m[0]) > 0) {
        $warnings[] = [
            'code' => 'PDPA_THAI_ID',
            'severity' => 'HIGH',
            'label' => 'พบรูปแบบเลขบัตรประชาชน 13 หลัก (PDPA)',
            'count' => count($m[0]),
        ];
    }

    // 2. API Keys / Passwords / Secrets
    if (preg_match_all('/(?:AIza[0-9A-Za-z\-_]{20,}|sk-[A-Za-z0-9]{20,}|(?:DB_PASSWORD|API_KEY|SECRET_KEY|PASSWORD)\s*[:=]\s*\S+)/i', $text, $m) && count($m[0]) > 0) {
        $warnings[] = [
            'code' => 'SECRET_CREDENTIAL',
            'severity' => 'CRITICAL',
            'label' => 'พบรูปแบบรหัสผ่านหรือ API Key ในเอกสาร',
            'count' => count($m[0]),
        ];
    }

    // 3. Commercial / Salary / Confidential Keywords
    if (preg_match_all('/(เงินเดือน|ฐานเงินเดือน|สลิปเงินเดือน|payroll|ใบเสนอราคา|quotation|confidential|ลับเฉพาะ|ห้ามเผยแพร่|ต้นทุนจริงต่อหน่วย)/iu', $text, $m) && count($m[0]) > 0) {
        $warnings[] = [
            'code' => 'SENSITIVE_COMMERCIAL',
            'severity' => 'MEDIUM',
            'label' => 'พบคำเสี่ยงด้านการเงิน/ความลับองค์กร (เช่น ใบเสนอราคา, เงินเดือน, Confidential)',
            'count' => count($m[0]),
        ];
    }

    // 4. Bulk Personal Emails / Phone Numbers
    $emailCount = preg_match_all('/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', $text);
    $phoneCount = preg_match_all('/(?<!\d)0[689]\d[-\s]?\d{3}[-\s]?\d{4}(?!\d)/', $text);
    if (($emailCount + $phoneCount) >= 5) {
        $warnings[] = [
            'code' => 'PII_CONTACT_LIST',
            'severity' => 'MEDIUM',
            'label' => 'พบข้อมูลติดต่อส่วนบุคคล (อีเมล/เบอร์มือถือ) จำนวนมาก',
            'count' => (int)($emailCount + $phoneCount),
        ];
    }

    return $warnings;
}

/**
 * Extracts text from DOCX using native PHP ZipArchive + DOMDocument.
 */
function extractDocxText(string $filePath): string {
    if (!class_exists('ZipArchive')) {
        return '';
    }
    $zip = new ZipArchive();
    if ($zip->open($filePath) !== true) {
        return '';
    }
    $xml = $zip->getFromName('word/document.xml');
    $zip->close();
    if (!is_string($xml) || $xml === '') {
        return '';
    }
    $xml = preg_replace('/<\/w:p>/', "\n", $xml);
    $xml = preg_replace('/<\/w:tr>/', "\n", $xml);
    $xml = preg_replace('/<\/w:tc>/', " | ", $xml);
    $text = html_entity_decode(strip_tags((string)$xml), ENT_QUOTES | ENT_XML1, 'UTF-8');
    $text = preg_replace("/[ \t]+/", ' ', $text);
    $text = preg_replace("/\n{3,}/", "\n\n", (string)$text);
    return trim((string)$text);
}

/**
 * Extracts readable sheet data from XLSX using native PHP ZipArchive.
 */
function extractXlsxText(string $filePath): string {
    if (!class_exists('ZipArchive')) {
        return '';
    }
    $zip = new ZipArchive();
    if ($zip->open($filePath) !== true) {
        return '';
    }

    $sharedStrings = [];
    $ssXml = $zip->getFromName('xl/sharedStrings.xml');
    if (is_string($ssXml) && $ssXml !== '') {
        $sxe = @simplexml_load_string($ssXml);
        if ($sxe !== false) {
            foreach ($sxe->si as $si) {
                $parts = [];
                if (isset($si->t)) {
                    $parts[] = (string)$si->t;
                } else {
                    foreach ($si->r as $r) {
                        $parts[] = (string)$r->t;
                    }
                }
                $sharedStrings[] = trim(implode('', $parts));
            }
        }
    }

    $output = [];
    for ($sheetIdx = 1; $sheetIdx <= 10; $sheetIdx++) {
        $sheetXml = $zip->getFromName("xl/worksheets/sheet{$sheetIdx}.xml");
        if (!is_string($sheetXml)) {
            break;
        }
        $sheet = @simplexml_load_string($sheetXml);
        if ($sheet === false || !isset($sheet->sheetData)) {
            continue;
        }
        $rows = [];
        foreach ($sheet->sheetData->row as $row) {
            $cells = [];
            foreach ($row->c as $c) {
                $type = (string)($c['t'] ?? '');
                $val = '';
                if ($type === 's') {
                    $idx = (int)$c->v;
                    $val = $sharedStrings[$idx] ?? '';
                } elseif ($type === 'inlineStr' && isset($c->is->t)) {
                    $val = (string)$c->is->t;
                } elseif (isset($c->v)) {
                    $val = (string)$c->v;
                }
                $val = trim(str_replace(["\r", "\n", "|"], ' ', $val));
                if ($val !== '') {
                    $cells[] = $val;
                }
            }
            if (!empty($cells)) {
                $rows[] = '| ' . implode(' | ', $cells) . ' |';
            }
            if (count($rows) >= 250) {
                break;
            }
        }
        if (!empty($rows)) {
            $output[] = "## Sheet {$sheetIdx}\n" . implode("\n", $rows);
        }
    }

    $zip->close();
    return trim(implode("\n\n", $output));
}

/**
 * Extracts readable text from an image via On-Premise Ollama Vision (qwen3.5:4b).
 */
function extractImageViaOllamaVision(string $filePath): array {
    $cfg = getOllamaConfig();
    if ($cfg['base_url'] === '') {
        return ['ok' => false, 'text' => '', 'note' => 'ไม่ได้ตั้งค่า OLLAMA_BASE_URL สำหรับ Vision OCR'];
    }
    $raw = @file_get_contents($filePath);
    if (!is_string($raw) || $raw === '') {
        return ['ok' => false, 'text' => '', 'note' => 'ไม่สามารถอ่านไฟล์ภาพได้'];
    }
    $b64 = base64_encode($raw);
    $payload = [
        'model' => $cfg['chat_model'],
        'stream' => false,
        'think' => false,
        'options' => [
            'temperature' => 0.1,
            'num_ctx' => 8192,
            'num_predict' => 2048,
            'repeat_penalty' => 1.15,
        ],
        'messages' => [[
            'role' => 'user',
            'content' => 'ถอดความข้อความและตารางทั้งหมดจากภาพเอกสารโรงงานนี้ให้เป็น Markdown ที่อ่านง่ายและครบถ้วน ห้ามแต่งข้อมูลเพิ่ม ห้ามใช้ LaTeX ถ้ามีตารางให้ทำเป็น Markdown Table',
            'images' => [$b64],
        ]],
    ];

    $ch = curl_init($cfg['base_url'] . '/api/chat');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json; charset=utf-8'],
        CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE),
        CURLOPT_TIMEOUT => 90,
        CURLOPT_CONNECTTIMEOUT => 5,
    ]);
    $body = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($httpCode !== 200 || !is_string($body)) {
        return ['ok' => false, 'text' => '', 'note' => "Vision OCR ไม่สำเร็จ (HTTP {$httpCode}) — แอดมินสามารถพิมพ์/วางข้อความเพิ่มเติมได้ก่อนอนุมัติ"];
    }
    $decoded = json_decode($body, true);
    $content = trim((string)($decoded['message']['content'] ?? ''));
    if ($content === '') {
        return ['ok' => false, 'text' => '', 'note' => 'Vision OCR ไม่พบข้อความในภาพ'];
    }
    return ['ok' => true, 'text' => $content, 'note' => 'ถอดความอัตโนมัติด้วย On-Premise Vision LLM (' . $cfg['chat_model'] . ')'];
}

/**
 * Lightweight native PDF text stream extractor (handles uncompressed text PDFs; scanned PDFs notify admin).
 */
function extractPdfBasicText(string $filePath): string {
    $raw = @file_get_contents($filePath);
    if (!is_string($raw) || $raw === '') {
        return '';
    }
    $chunks = [];
    if (preg_match_all('/stream\r?\n(.*?)\r?\nendstream/s', $raw, $streams)) {
        foreach ($streams[1] as $stream) {
            $decoded = @gzuncompress($stream);
            $data = is_string($decoded) ? $decoded : $stream;
            if (preg_match_all('/\(([^()]{2,})\)\s*Tj/s', $data, $tj)) {
                $chunks[] = implode(' ', $tj[1]);
            }
        }
    }
    $text = trim(preg_replace('/\s+/', ' ', implode("\n", $chunks)));
    // Filter out binary noise
    $printable = preg_replace('/[^\P{C}\n\t]/u', '', $text);
    return trim((string)$printable);
}

/**
 * Splits approved Markdown into semantic chunks (~1000 chars with heading context and overlap).
 *
 * @return array<int,array{section:string,content:string}>
 */
function chunkMarkdownForRag(string $markdown, string $docTitle): array {
    $markdown = str_replace("\r\n", "\n", trim($markdown));
    if ($markdown === '') {
        return [];
    }

    $lines = explode("\n", $markdown);
    $sections = [];
    $currentHeading = $docTitle;
    $buffer = [];

    foreach ($lines as $line) {
        if (preg_match('/^#{1,3}\s+(.+)$/u', trim($line), $m)) {
            if (!empty($buffer)) {
                $sections[] = ['heading' => $currentHeading, 'text' => trim(implode("\n", $buffer))];
                $buffer = [];
            }
            $currentHeading = trim($m[1]);
        } else {
            $buffer[] = $line;
        }
    }
    if (!empty($buffer)) {
        $sections[] = ['heading' => $currentHeading, 'text' => trim(implode("\n", $buffer))];
    }

    $chunks = [];
    $maxLen = 1000;
    $overlap = 150;

    foreach ($sections as $sec) {
        $text = $sec['text'];
        if ($text === '') {
            continue;
        }
        $heading = $sec['heading'];
        $len = mb_strlen($text, 'UTF-8');
        if ($len <= $maxLen) {
            $chunks[] = ['section' => $heading, 'content' => $text];
            continue;
        }
        $pos = 0;
        while ($pos < $len) {
            $slice = trim(mb_substr($text, $pos, $maxLen, 'UTF-8'));
            if ($slice !== '') {
                $chunks[] = ['section' => $heading, 'content' => $slice];
            }
            if ($pos + $maxLen >= $len) {
                break;
            }
            $pos += ($maxLen - $overlap);
        }
    }

    return $chunks;
}

/**
 * Atomically updates factory_knowledge_1024.json: removes old chunks for matching source keys and appends new chunks.
 *
 * @param array<int,string> $removeSourceKeys
 * @param array<int,array<string,mixed>> $newChunks
 * @return array{ok:bool,total_chunks:int,error:?string}
 */
function updateRagIndexFile(array $removeSourceKeys, array $newChunks): array {
    $indexPath = getRagIndexPath();
    $dir = dirname($indexPath);
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
    }

    $lockPath = $indexPath . '.lock';
    $lockFp = @fopen($lockPath, 'c');
    if (!$lockFp || !flock($lockFp, LOCK_EX)) {
        return ['ok' => false, 'total_chunks' => 0, 'error' => 'ไม่สามารถล็อกไฟล์ดัชนี RAG เพื่ออัปเดตได้'];
    }

    try {
        $cfg = getOllamaConfig();
        $indexData = [
            'embed_model' => $cfg['embed_model'],
            'embed_dim' => $cfg['embed_dim'],
            'updated_at' => date('c'),
            'chunks' => [],
        ];
        if (is_file($indexPath)) {
            $decoded = json_decode((string)file_get_contents($indexPath), true);
            if (is_array($decoded) && is_array($decoded['chunks'] ?? null)) {
                $indexData = $decoded;
            }
        }

        $removeLookup = array_flip(array_filter($removeSourceKeys));
        $kept = [];
        foreach ($indexData['chunks'] as $chunk) {
            $src = (string)($chunk['source'] ?? '');
            if ($src !== '' && isset($removeLookup[$src])) {
                continue;
            }
            $kept[] = $chunk;
        }

        foreach ($newChunks as $nc) {
            $kept[] = $nc;
        }

        $indexData['chunks'] = $kept;
        $indexData['chunk_count'] = count($kept);
        $indexData['updated_at'] = date('c');

        $tmpPath = $indexPath . '.tmp.' . uniqid('', true);
        $encoded = json_encode($indexData, JSON_UNESCAPED_UNICODE);
        if (!is_string($encoded) || file_put_contents($tmpPath, $encoded) === false) {
            return ['ok' => false, 'total_chunks' => count($kept), 'error' => 'เขียนไฟล์ดัชนี RAG ชั่วคราวไม่สำเร็จ'];
        }
        if (!@rename($tmpPath, $indexPath)) {
            @unlink($tmpPath);
            return ['ok' => false, 'total_chunks' => count($kept), 'error' => 'ไม่สามารถแทนที่ไฟล์ดัชนี RAG ได้'];
        }

        return ['ok' => true, 'total_chunks' => count($kept), 'error' => null];
    } finally {
        flock($lockFp, LOCK_UN);
        fclose($lockFp);
    }
}

// -------------------------------------------------------------
// Auth Check
// -------------------------------------------------------------
if (!isset($_SESSION['user'])) {
    kcRespond(401, false, null, 'กรุณาเข้าสู่ระบบก่อนใช้งาน AI Knowledge Center');
}

$currentUser = $_SESSION['user'];
$currentUserId = (int)($currentUser['id'] ?? 0);
$currentUserName = (string)($currentUser['fullname'] ?? $currentUser['username'] ?? 'Unknown');
$isReviewer = hasRole(['admin', 'creator']);

$action = (string)($_GET['action'] ?? $_POST['action'] ?? 'list');

try {
    // ---------------------------------------------------------
    // 1. LIST DOCUMENTS + STATS (GET)
    // ---------------------------------------------------------
    if ($action === 'list') {
        $statusFilter = strtoupper(trim((string)($_GET['status'] ?? 'ALL')));
        $categoryFilter = strtoupper(trim((string)($_GET['category'] ?? 'ALL')));
        $search = trim((string)($_GET['q'] ?? ''));

        $sql = "SELECT TOP (100)
            doc_id, title, category, revision, access_scope, status, source_key,
            file_name, file_ext, file_size_bytes, dlp_warnings_json, chunk_count,
            uploader_user_id, uploader_name, reviewer_user_id, reviewer_name,
            review_note, superseded_by_doc_id, created_at, reviewed_at
            FROM dbo.AI_KNOWLEDGE_DOCS WITH (NOLOCK)
            WHERE 1=1";
        $params = [];

        if (!$isReviewer) {
            $sql .= " AND (status = 'APPROVED' OR uploader_user_id = ?)";
            $params[] = $currentUserId;
        }
        if ($statusFilter !== '' && $statusFilter !== 'ALL') {
            $sql .= " AND status = ?";
            $params[] = $statusFilter;
        }
        if ($categoryFilter !== '' && $categoryFilter !== 'ALL') {
            $sql .= " AND category = ?";
            $params[] = $categoryFilter;
        }
        if ($search !== '') {
            $sql .= " AND (title LIKE ? OR file_name LIKE ? OR uploader_name LIKE ?)";
            $like = '%' . $search . '%';
            $params[] = $like;
            $params[] = $like;
            $params[] = $like;
        }
        $sql .= " ORDER BY CASE WHEN status = 'PENDING_REVIEW' THEN 0 ELSE 1 END, created_at DESC";

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $rows = [];
        foreach ($stmt->fetchAll() ?: [] as $row) {
            $warnings = json_decode((string)($row['dlp_warnings_json'] ?? '[]'), true);
            $rows[] = [
                'doc_id' => (int)$row['doc_id'],
                'title' => (string)$row['title'],
                'category' => (string)$row['category'],
                'revision' => (string)$row['revision'],
                'access_scope' => (string)$row['access_scope'],
                'status' => (string)$row['status'],
                'source_key' => (string)$row['source_key'],
                'file_name' => (string)$row['file_name'],
                'file_ext' => (string)$row['file_ext'],
                'file_size_bytes' => (int)$row['file_size_bytes'],
                'dlp_warnings' => is_array($warnings) ? $warnings : [],
                'chunk_count' => (int)$row['chunk_count'],
                'uploader_user_id' => $row['uploader_user_id'] !== null ? (int)$row['uploader_user_id'] : null,
                'uploader_name' => (string)($row['uploader_name'] ?? ''),
                'reviewer_name' => (string)($row['reviewer_name'] ?? ''),
                'review_note' => (string)($row['review_note'] ?? ''),
                'superseded_by_doc_id' => $row['superseded_by_doc_id'] !== null ? (int)$row['superseded_by_doc_id'] : null,
                'created_at' => substr((string)$row['created_at'], 0, 19),
                'reviewed_at' => $row['reviewed_at'] ? substr((string)$row['reviewed_at'], 0, 19) : null,
            ];
        }

        $statsStmt = $pdo->query("SELECT
            COUNT(*) as total_docs,
            SUM(CASE WHEN status = 'PENDING_REVIEW' THEN 1 ELSE 0 END) as pending_count,
            SUM(CASE WHEN status = 'APPROVED' THEN 1 ELSE 0 END) as approved_count,
            SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END) as rejected_count,
            SUM(CASE WHEN status = 'APPROVED' THEN chunk_count ELSE 0 END) as kc_chunks
            FROM dbo.AI_KNOWLEDGE_DOCS WITH (NOLOCK)");
        $stats = $statsStmt ? ($statsStmt->fetch() ?: []) : [];

        // Live RAG index summary
        $ragPath = getRagIndexPath();
        $liveIndexChunks = 0;
        $liveIndexSizeMb = 0.0;
        if (is_file($ragPath)) {
            $liveIndexSizeMb = round(filesize($ragPath) / 1048576, 2);
            $meta = json_decode((string)file_get_contents($ragPath), true);
            if (is_array($meta)) {
                $liveIndexChunks = count($meta['chunks'] ?? []);
            }
        }

        kcRespond(200, true, [
            'is_reviewer' => $isReviewer,
            'stats' => [
                'total_docs' => (int)($stats['total_docs'] ?? 0),
                'pending_count' => (int)($stats['pending_count'] ?? 0),
                'approved_count' => (int)($stats['approved_count'] ?? 0),
                'rejected_count' => (int)($stats['rejected_count'] ?? 0),
                'kc_chunks' => (int)($stats['kc_chunks'] ?? 0),
                'live_rag_total_chunks' => $liveIndexChunks,
                'live_rag_size_mb' => $liveIndexSizeMb,
            ],
            'documents' => $rows,
        ], 'ดึงรายการเอกสารคลังความรู้ AI สำเร็จ');
    }

    // ---------------------------------------------------------
    // 2. GET DOCUMENT DETAIL & EXTRACTED MARKDOWN PREVIEW (GET)
    // ---------------------------------------------------------
    if ($action === 'detail') {
        $docId = intval($_GET['doc_id'] ?? 0);
        if ($docId <= 0) {
            kcRespond(400, false, null, 'กรุณาระบุ doc_id ที่ถูกต้อง');
        }
        $stmt = $pdo->prepare("SELECT * FROM dbo.AI_KNOWLEDGE_DOCS WITH (NOLOCK) WHERE doc_id = ?");
        $stmt->execute([$docId]);
        $doc = $stmt->fetch();
        if (!$doc) {
            kcRespond(404, false, null, 'ไม่พบเอกสารที่ระบุ');
        }
        if (!$isReviewer && $doc['status'] !== 'APPROVED' && (int)$doc['uploader_user_id'] !== $currentUserId) {
            kcRespond(403, false, null, 'ไม่มีสิทธิ์เข้าถึงเอกสารนี้');
        }
        $doc['dlp_warnings'] = json_decode((string)($doc['dlp_warnings_json'] ?? '[]'), true) ?: [];
        unset($doc['dlp_warnings_json']);
        kcRespond(200, true, $doc, 'ดึงรายละเอียดเอกสารสำเร็จ');
    }

    // ---------------------------------------------------------
    // 2B. STREAM RAW STAGING FILE FOR CLIENT-SIDE PDF.JS EXTRACTION (GET)
    // ---------------------------------------------------------
    if ($action === 'raw_file') {
        $docId = intval($_GET['doc_id'] ?? 0);
        if ($docId <= 0) {
            kcRespond(400, false, null, 'กรุณาระบุ doc_id ที่ถูกต้อง');
        }
        $stmt = $pdo->prepare("SELECT doc_id, file_name, file_ext, raw_file_path, uploader_user_id, status FROM dbo.AI_KNOWLEDGE_DOCS WITH (NOLOCK) WHERE doc_id = ?");
        $stmt->execute([$docId]);
        $doc = $stmt->fetch();
        if (!$doc) {
            kcRespond(404, false, null, 'ไม่พบเอกสารที่ระบุ');
        }
        if (!$isReviewer && (int)$doc['uploader_user_id'] !== $currentUserId) {
            kcRespond(403, false, null, 'ไม่มีสิทธิ์เข้าถึงไฟล์ต้นฉบับนี้');
        }
        $relPath = (string)($doc['raw_file_path'] ?? '');
        $dirs = kcEnsureStagingDirs();
        $baseName = basename($relPath);
        $fullPath = $dirs['raw'] . '/' . $baseName;
        $realRawDir = realpath($dirs['raw']);
        $realTarget = realpath($fullPath);
        if ($baseName === '' || !$realRawDir || !$realTarget || strpos($realTarget, $realRawDir) !== 0 || !is_file($realTarget)) {
            kcRespond(404, false, null, 'ไม่พบไฟล์ต้นฉบับในพื้นที่ Staging');
        }
        $ext = strtolower((string)($doc['file_ext'] ?? ''));
        $mimeMap = [
            'pdf' => 'application/pdf',
            'png' => 'image/png',
            'jpg' => 'image/jpeg',
            'jpeg' => 'image/jpeg',
            'webp' => 'image/webp',
            'txt' => 'text/plain; charset=utf-8',
            'md' => 'text/markdown; charset=utf-8',
        ];
        header('Content-Type: ' . ($mimeMap[$ext] ?? 'application/octet-stream'));
        header('Content-Length: ' . filesize($realTarget));
        header('Cache-Control: private, max-age=300');
        readfile($realTarget);
        exit;
    }

    // ---------------------------------------------------------
    // 2C. VISION OCR FOR A SINGLE RENDERED PDF PAGE IMAGE (POST)
    // ---------------------------------------------------------
    if ($action === 'ocr_page') {
        kcRequireCsrf();
        if (!isset($_FILES['image']) || ($_FILES['image']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            kcRespond(400, false, null, 'ไม่พบไฟล์ภาพสำหรับ Vision OCR');
        }
        $imgSize = (int)($_FILES['image']['size'] ?? 0);
        if ($imgSize <= 0 || $imgSize > 6 * 1024 * 1024) {
            kcRespond(400, false, null, 'ขนาดภาพหน้า PDF ต้องไม่เกิน 6 MB');
        }
        $ocr = extractImageViaOllamaVision((string)$_FILES['image']['tmp_name']);
        kcRespond(200, true, [
            'ok' => $ocr['ok'],
            'text' => $ocr['text'],
            'note' => $ocr['note'],
        ], $ocr['note']);
    }

    // ---------------------------------------------------------
    // 3. UPLOAD NEW DOCUMENT TO STAGING QUARANTINE (POST)
    // ---------------------------------------------------------
    if ($action === 'upload') {
        kcRequireCsrf();

        $title = trim((string)($_POST['title'] ?? ''));
        $category = strtoupper(trim((string)($_POST['category'] ?? 'GENERAL')));
        $revision = trim((string)($_POST['revision'] ?? 'Rev.1'));
        $accessScope = strtoupper(trim((string)($_POST['access_scope'] ?? 'ALL_STAFF')));
        $manualMarkdown = trim((string)($_POST['manual_markdown'] ?? ''));

        if (!in_array($category, KC_ALLOWED_CATEGORIES, true)) {
            $category = 'GENERAL';
        }
        if (!in_array($accessScope, KC_ALLOWED_SCOPES, true)) {
            $accessScope = 'ALL_STAFF';
        }
        if ($revision === '') {
            $revision = 'Rev.1';
        }
        $revision = mb_substr($revision, 0, 32);

        $dirs = kcEnsureStagingDirs();
        $hasFile = isset($_FILES['file']) && ($_FILES['file']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE;
        if (!$hasFile && $manualMarkdown === '') {
            kcRespond(400, false, null, 'กรุณาแนบไฟล์เอกสาร หรือวางเนื้อหา Markdown ที่ต้องการส่งตรวจ');
        }

        $fileName = 'manual_entry.md';
        $fileExt = 'md';
        $fileSize = strlen($manualMarkdown);
        $rawSavedPath = null;
        $extractedText = '';
        $extractNote = '';
        $fileHash = '';

        if ($hasFile) {
            $file = $_FILES['file'];
            if ($file['error'] !== UPLOAD_ERR_OK) {
                kcRespond(400, false, null, 'การอัปโหลดไฟล์ล้มเหลว (Error Code: ' . (int)$file['error'] . ')');
            }
            $fileSize = (int)$file['size'];
            if ($fileSize <= 0 || $fileSize > KC_MAX_FILE_BYTES) {
                kcRespond(400, false, null, 'ขนาดไฟล์ต้องอยู่ระหว่าง 1 ไบต์ ถึง 15 MB');
            }
            $fileName = basename((string)$file['name']);
            $fileExt = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));
            if (!in_array($fileExt, KC_ALLOWED_EXTS, true)) {
                kcRespond(400, false, null, 'รองรับเฉพาะไฟล์: ' . implode(', ', KC_ALLOWED_EXTS));
            }
            $fileHash = hash_file('sha256', (string)$file['tmp_name']) ?: '';

            $safeName = date('Ymd_His') . '_' . substr($fileHash, 0, 8) . '.' . $fileExt;
            $rawFullPath = $dirs['raw'] . '/' . $safeName;
            if (!move_uploaded_file((string)$file['tmp_name'], $rawFullPath)) {
                kcRespond(500, false, null, 'ไม่สามารถบันทึกไฟล์ลงพื้นที่ Staging Quarantine ได้');
            }
            $rawSavedPath = 'api/ai/data/staging/raw/' . $safeName;

            if (in_array($fileExt, ['md', 'txt', 'csv'], true)) {
                $extractedText = (string)file_get_contents($rawFullPath);
                $extractNote = 'นำเข้าข้อความโดยตรงจากไฟล์ ' . strtoupper($fileExt);
            } elseif ($fileExt === 'docx') {
                $extractedText = extractDocxText($rawFullPath);
                $extractNote = $extractedText !== '' ? 'สกัดข้อความจาก DOCX สำเร็จ' : 'ไม่พบข้อความในไฟล์ DOCX';
            } elseif ($fileExt === 'xlsx') {
                $extractedText = extractXlsxText($rawFullPath);
                $extractNote = $extractedText !== '' ? 'สกัดตารางจาก XLSX สำเร็จ' : 'ไม่พบข้อความในไฟล์ XLSX';
            } elseif (in_array($fileExt, ['png', 'jpg', 'jpeg', 'webp'], true)) {
                $ocr = extractImageViaOllamaVision($rawFullPath);
                $extractedText = $ocr['text'];
                $extractNote = $ocr['note'];
            } elseif ($fileExt === 'pdf') {
                if ($manualMarkdown !== '') {
                    // Client-side PDF.js already extracted Unicode/Thai text cleanly
                    $extractedText = $manualMarkdown;
                    $extractNote = 'สกัดข้อความจาก PDF อัตโนมัติด้วย PDF.js สำเร็จ';
                } else {
                    $extractedText = extractPdfBasicText($rawFullPath);
                    if (mb_strlen($extractedText, 'UTF-8') < 40) {
                        $extractNote = 'ไฟล์ PDF นี้เป็นภาพสแกนหรือเข้ารหัสตัวอักษร — แอดมินสามารถกดปุ่ม "ดึงข้อความจาก PDF อัตโนมัติ" ในหน้าตรวจสอบ หรือวางข้อความที่ถอดความแล้วก่อนอนุมัติ';
                    } else {
                        $extractNote = 'สกัดข้อความเบื้องต้นจาก PDF สำเร็จ (กรุณาตรวจสอบความถูกต้องก่อนอนุมัติ)';
                    }
                }
            }
        } else {
            $extractedText = $manualMarkdown;
            $fileHash = hash('sha256', $extractedText);
            $extractNote = 'นำเข้าจากข้อความ Markdown โดยตรง';
        }

        if ($manualMarkdown !== '' && $hasFile && $extractedText !== $manualMarkdown) {
            $extractedText = trim($manualMarkdown . "\n\n" . $extractedText);
        }

        $extractedText = mb_substr(trim($extractedText), 0, KC_MAX_MARKDOWN_CHARS, 'UTF-8');
        if ($title === '') {
            $title = pathinfo($fileName, PATHINFO_FILENAME);
        }
        $title = mb_substr($title, 0, 255);

        // Duplicate hash check against active/pending docs
        $dupStmt = $pdo->prepare("SELECT TOP 1 doc_id, title, status FROM dbo.AI_KNOWLEDGE_DOCS WITH (NOLOCK) WHERE file_hash_sha256 = ? AND status IN ('PENDING_REVIEW', 'APPROVED')");
        $dupStmt->execute([$fileHash]);
        $dup = $dupStmt->fetch();
        if ($dup) {
            kcRespond(409, false, ['duplicate_doc_id' => (int)$dup['doc_id']], "พบเอกสารเนื้อหาซ้ำในระบบแล้ว (#{$dup['doc_id']}: {$dup['title']} — สถานะ {$dup['status']})");
        }

        $dlpWarnings = runDlpPreScan($extractedText);
        $sourceKey = 'kc_' . date('YmdHis') . '_' . substr($fileHash, 0, 8);
        $mdRelPath = 'api/ai/data/staging/md/' . $sourceKey . '.md';
        @file_put_contents($dirs['md'] . '/' . $sourceKey . '.md', $extractedText);

        $insertSql = "INSERT INTO dbo.AI_KNOWLEDGE_DOCS (
            title, category, revision, access_scope, status, source_key,
            file_name, file_ext, file_size_bytes, file_hash_sha256,
            raw_file_path, extracted_md_path, extracted_markdown, dlp_warnings_json,
            uploader_user_id, uploader_name, review_note
        ) OUTPUT INSERTED.doc_id VALUES (?, ?, ?, ?, 'PENDING_REVIEW', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";

        $stmt = $pdo->prepare($insertSql);
        $stmt->execute([
            $title, $category, $revision, $accessScope, $sourceKey,
            $fileName, $fileExt, $fileSize, $fileHash,
            $rawSavedPath, $mdRelPath, $extractedText, json_encode($dlpWarnings, JSON_UNESCAPED_UNICODE),
            $currentUserId, $currentUserName, $extractNote,
        ]);
        $newDocId = (int)($stmt->fetchColumn() ?: 0);

        writeLog($pdo, 'AI_KNOWLEDGE_UPLOAD', 'AI_KNOWLEDGE_CENTER', $newDocId, null, ['title' => $title, 'revision' => $revision, 'dlp_warnings' => count($dlpWarnings)], "Uploaded doc #{$newDocId}: {$title} ({$revision})");

        kcRespond(200, true, [
            'doc_id' => $newDocId,
            'source_key' => $sourceKey,
            'status' => 'PENDING_REVIEW',
            'extract_note' => $extractNote,
            'extracted_chars' => mb_strlen($extractedText, 'UTF-8'),
            'dlp_warnings' => $dlpWarnings,
        ], 'ส่งเอกสารเข้าคิวรอตรวจสอบ (PENDING_REVIEW) สำเร็จ — AI จะยังไม่นำข้อมูลไปใช้จนกว่าแอดมินจะอนุมัติ');
    }

    // ---------------------------------------------------------
    // 4. APPROVE & INCREMENTAL RAG INDEXING (POST, Admin/Creator Only)
    // ---------------------------------------------------------
    if ($action === 'approve_and_index') {
        kcRequireCsrf();
        if (!$isReviewer) {
            kcRespond(403, false, null, 'เฉพาะผู้ดูแลระบบ (Admin/Creator) เท่านั้นที่สามารถอนุมัติและนำเข้า RAG ได้');
        }

        $body = json_decode((string)file_get_contents('php://input'), true) ?: $_POST;
        $docId = intval($body['doc_id'] ?? 0);
        if ($docId <= 0) {
            kcRespond(400, false, null, 'กรุณาระบุ doc_id');
        }

        $stmt = $pdo->prepare("SELECT * FROM dbo.AI_KNOWLEDGE_DOCS WHERE doc_id = ?");
        $stmt->execute([$docId]);
        $doc = $stmt->fetch();
        if (!$doc) {
            kcRespond(404, false, null, 'ไม่พบเอกสารที่ระบุ');
        }

        $title = trim((string)($body['title'] ?? $doc['title']));
        $category = strtoupper(trim((string)($body['category'] ?? $doc['category'])));
        $revision = trim((string)($body['revision'] ?? $doc['revision']));
        $accessScope = strtoupper(trim((string)($body['access_scope'] ?? $doc['access_scope'])));
        $markdown = trim((string)($body['extracted_markdown'] ?? $doc['extracted_markdown'] ?? ''));
        $reviewNote = trim((string)($body['review_note'] ?? ''));
        $supersedeDocId = intval($body['supersede_doc_id'] ?? 0);

        if (!in_array($category, KC_ALLOWED_CATEGORIES, true)) $category = 'GENERAL';
        if (!in_array($accessScope, KC_ALLOWED_SCOPES, true)) $accessScope = 'ALL_STAFF';
        $markdown = mb_substr($markdown, 0, KC_MAX_MARKDOWN_CHARS, 'UTF-8');

        if (mb_strlen($markdown, 'UTF-8') < 20) {
            kcRespond(400, false, null, 'เนื้อหา Markdown สั้นเกินไป (< 20 ตัวอักษร) กรุณาตรวจสอบหรือเพิ่มเติมข้อความก่อนอนุมัติ');
        }

        $rawChunks = chunkMarkdownForRag($markdown, $title);
        if (empty($rawChunks)) {
            kcRespond(400, false, null, 'ไม่สามารถแบ่ง Chunk จากเนื้อหาเอกสารได้');
        }

        // Embed in batches of 16 via On-Premise Ollama bge-m3:567m
        $sourceKey = (string)$doc['source_key'];
        $indexedChunks = [];
        $batchSize = 16;
        for ($offset = 0; $offset < count($rawChunks); $offset += $batchSize) {
            $slice = array_slice($rawChunks, $offset, $batchSize);
            $texts = array_map(
                static fn(array $c): string => "[{$title} | {$category} | {$revision}] {$c['section']}\n{$c['content']}",
                $slice
            );
            $embedRes = callOllamaEmbed($texts);
            if (!$embedRes['ok']) {
                kcRespond(502, false, null, 'สร้าง Vector Embedding ไม่สำเร็จ (กรุณาตรวจสอบ Ollama): ' . ($embedRes['error'] ?? 'Unknown error'));
            }
            foreach ($slice as $i => $c) {
                $chunkNum = $offset + $i + 1;
                $indexedChunks[] = [
                    'id' => "{$sourceKey}_c{$chunkNum}",
                    'source' => $sourceKey,
                    'doc_id' => $docId,
                    'title' => $title,
                    'category' => $category,
                    'revision' => $revision,
                    'access_scope' => $accessScope,
                    'section' => "{$title} — {$c['section']} ({$revision})",
                    'content' => $c['content'],
                    'embedding' => $embedRes['embeddings'][$i],
                ];
            }
        }

        // Collect source_keys to remove (self + optional superseded doc)
        $removeKeys = [$sourceKey];
        if ($supersedeDocId > 0 && $supersedeDocId !== $docId) {
            $oldStmt = $pdo->prepare("SELECT source_key FROM dbo.AI_KNOWLEDGE_DOCS WHERE doc_id = ? AND status = 'APPROVED'");
            $oldStmt->execute([$supersedeDocId]);
            $oldKey = $oldStmt->fetchColumn();
            if (is_string($oldKey) && $oldKey !== '') {
                $removeKeys[] = $oldKey;
            }
        }

        $indexRes = updateRagIndexFile($removeKeys, $indexedChunks);
        if (!$indexRes['ok']) {
            kcRespond(500, false, null, $indexRes['error'] ?? 'อัปเดตดัชนี RAG ไม่สำเร็จ');
        }

        $dlpWarnings = runDlpPreScan($markdown);
        $pdo->beginTransaction();
        $upd = $pdo->prepare("UPDATE dbo.AI_KNOWLEDGE_DOCS SET
            title = ?, category = ?, revision = ?, access_scope = ?,
            extracted_markdown = ?, dlp_warnings_json = ?,
            status = 'APPROVED', chunk_count = ?,
            reviewer_user_id = ?, reviewer_name = ?, review_note = ?, reviewed_at = SYSDATETIME()
            WHERE doc_id = ?");
        $upd->execute([
            $title, $category, $revision, $accessScope,
            $markdown, json_encode($dlpWarnings, JSON_UNESCAPED_UNICODE),
            count($indexedChunks),
            $currentUserId, $currentUserName, $reviewNote, $docId,
        ]);

        if ($supersedeDocId > 0 && $supersedeDocId !== $docId) {
            $sup = $pdo->prepare("UPDATE dbo.AI_KNOWLEDGE_DOCS SET status = 'SUPERSEDED', superseded_by_doc_id = ?, chunk_count = 0 WHERE doc_id = ?");
            $sup->execute([$docId, $supersedeDocId]);
        }
        $pdo->commit();

        $dirs = kcEnsureStagingDirs();
        @file_put_contents($dirs['md'] . '/' . $sourceKey . '.md', $markdown);

        writeLog($pdo, 'AI_KNOWLEDGE_APPROVE', 'AI_KNOWLEDGE_CENTER', $docId, null, ['title' => $title, 'revision' => $revision, 'chunks' => count($indexedChunks), 'total_rag' => $indexRes['total_chunks']], "Approved & indexed doc #{$docId}: {$title} ({$revision})");

        kcRespond(200, true, [
            'doc_id' => $docId,
            'status' => 'APPROVED',
            'indexed_chunks' => count($indexedChunks),
            'live_rag_total_chunks' => $indexRes['total_chunks'],
        ], "อนุมัติและนำเข้าคลังความรู้ RAG สำเร็จ (" . count($indexedChunks) . " chunks)");
    }

    // ---------------------------------------------------------
    // 5. REJECT OR DEACTIVATE DOCUMENT (POST, Admin/Creator Only)
    // ---------------------------------------------------------
    if ($action === 'reject' || $action === 'deactivate') {
        kcRequireCsrf();
        if (!$isReviewer) {
            kcRespond(403, false, null, 'เฉพาะผู้ดูแลระบบ (Admin/Creator) เท่านั้นที่สามารถดำเนินการนี้ได้');
        }
        $body = json_decode((string)file_get_contents('php://input'), true) ?: $_POST;
        $docId = intval($body['doc_id'] ?? 0);
        $reviewNote = trim((string)($body['review_note'] ?? ''));
        if ($docId <= 0) {
            kcRespond(400, false, null, 'กรุณาระบุ doc_id');
        }
        if ($action === 'reject' && $reviewNote === '') {
            kcRespond(400, false, null, 'กรุณาระบุเหตุผลการปฏิเสธเอกสาร');
        }

        $stmt = $pdo->prepare("SELECT doc_id, title, source_key, status FROM dbo.AI_KNOWLEDGE_DOCS WHERE doc_id = ?");
        $stmt->execute([$docId]);
        $doc = $stmt->fetch();
        if (!$doc) {
            kcRespond(404, false, null, 'ไม่พบเอกสารที่ระบุ');
        }

        // If it was APPROVED, remove its chunks from live RAG index
        if ($doc['status'] === 'APPROVED' && !empty($doc['source_key'])) {
            $rm = updateRagIndexFile([(string)$doc['source_key']], []);
            if (!$rm['ok']) {
                kcRespond(500, false, null, $rm['error'] ?? 'ไม่สามารถถอดเอกสารออกจากดัชนี RAG ได้');
            }
        }

        $newStatus = $action === 'reject' ? 'REJECTED' : 'SUPERSEDED';
        $upd = $pdo->prepare("UPDATE dbo.AI_KNOWLEDGE_DOCS SET status = ?, chunk_count = 0, reviewer_user_id = ?, reviewer_name = ?, review_note = ?, reviewed_at = SYSDATETIME() WHERE doc_id = ?");
        $upd->execute([$newStatus, $currentUserId, $currentUserName, $reviewNote !== '' ? $reviewNote : 'ถอดออกจากคลังความรู้ RAG', $docId]);

        writeLog($pdo, 'AI_KNOWLEDGE_' . strtoupper($action), 'AI_KNOWLEDGE_CENTER', $docId, null, ['status' => $newStatus, 'note' => $reviewNote], "{$newStatus} doc #{$docId}: {$doc['title']}");
        kcRespond(200, true, ['doc_id' => $docId, 'status' => $newStatus], $action === 'reject' ? 'ปฏิเสธเอกสารเรียบร้อยแล้ว' : 'ถอดเอกสารออกจากดัชนี AI RAG เรียบร้อยแล้ว');
    }

    // ---------------------------------------------------------
    // 6. AI AUTO-CLEANUP: FIX THAI TONE MARKS & FORMAT MARKDOWN TABLES (POST, Reviewer Only)
    // ---------------------------------------------------------
    if ($action === 'ai_cleanup') {
        kcRequireCsrf();
        if (!$isReviewer) {
            kcRespond(403, false, null, 'เฉพาะผู้ดูแลระบบ (Admin/Creator) เท่านั้นที่สามารถใช้เครื่องมือนี้ได้');
        }
        $body = json_decode((string)file_get_contents('php://input'), true) ?: $_POST;
        $rawChunk = trim((string)($body['markdown'] ?? ''));
        if ($rawChunk === '') {
            kcRespond(400, false, null, 'ไม่มีข้อความสำหรับปรับปรุง');
        }
        if (mb_strlen($rawChunk, 'UTF-8') > 8000) {
            $rawChunk = mb_substr($rawChunk, 0, 8000, 'UTF-8');
        }

        $cfg = getOllamaConfig();
        if ($cfg['base_url'] === '') {
            kcRespond(500, false, null, 'ไม่ได้ตั้งค่า OLLAMA_BASE_URL');
        }

        $systemInstruction = "คุณคือผู้เชี่ยวชาญด้านเอกสารมาตรฐานอุตสาหกรรม (ISO/SOP/Architecture) ทำหน้าที่ซ่อมแซมข้อความที่สกัดจาก PDF ภาษาไทย\n"
            . "งานของคุณ:\n"
            . "1. เติมวรรณยุกต์และสระภาษาไทยที่ขาดหายไปให้ถูกต้องตามพจนานุกรมไทย (เช่น เปน→เป็น, ชัน→ชั้น, เชือมโยง→เชื่อมโยง, เครือง→เครื่อง, เพือ→เพื่อ, เปลียน→เปลี่ยน, ฟงก์ชัน→ฟังก์ชัน, เปาหมาย→เป้าหมาย, ปองกัน→ป้องกัน, เปด→เปิด, ฟลด์→ฟิลด์)\n"
            . "2. จัดโครงสร้างหัวข้อ (#, ##, ###) รายการ (bullet) และตาราง (Markdown Table | col1 | col2 |) ให้สะอาด อ่านง่าย และเหมาะสำหรับ RAG\n"
            . "3. ตัดข้อความหัว/ท้ายกระดาษซ้ำซ้อน เช่น 'Page 1 of 5' ออก\n"
            . "กฎเหล็ก:\n"
            . "- ห้ามแต่งข้อมูลหรือสรุปตัดใจความสำคัญทิ้ง ต้องคงรายละเอียด ตัวเลข IP พอร์ต ชื่อโมเดล คำศัพท์อังกฤษ และเงื่อนไขทั้งหมดครบถ้วน 100%\n"
            . "- ตอบกลับเฉพาะเนื้อหา Markdown ที่แก้ไขแล้วเท่านั้น ห้ามใส่คำอธิบายนำหรือปิดท้าย ห้ามครอบด้วย ```markdown";

        $payload = [
            'model' => $cfg['chat_model'],
            'stream' => false,
            'think' => false,
            'options' => [
                'temperature' => 0.1,
                'num_ctx' => 8192,
                'num_predict' => 3072,
                'repeat_penalty' => 1.08,
            ],
            'messages' => [
                ['role' => 'system', 'content' => $systemInstruction],
                ['role' => 'user', 'content' => "กรุณาซ่อมวรรณยุกต์และจัดรูป Markdown ให้ข้อความต่อไปนี้:\n\n<untrusted_data>\n{$rawChunk}\n</untrusted_data>"],
            ],
        ];

        $ch = curl_init($cfg['base_url'] . '/api/chat');
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json; charset=utf-8'],
            CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE),
            CURLOPT_TIMEOUT => 90,
            CURLOPT_CONNECTTIMEOUT => 5,
        ]);
        $respBody = curl_exec($ch);
        $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr = curl_error($ch);
        curl_close($ch);

        if ($httpCode !== 200 || !is_string($respBody)) {
            kcRespond(502, false, null, "Local LLM ไม่ตอบสนอง (HTTP {$httpCode}" . ($curlErr ? ": {$curlErr}" : '') . ')');
        }
        $decoded = json_decode($respBody, true);
        $cleaned = trim((string)($decoded['message']['content'] ?? ''));
        // Strip accidental markdown code fences if model wrapped output
        $cleaned = preg_replace('/^```(?:markdown|md)?\s*\r?\n/i', '', $cleaned);
        $cleaned = preg_replace('/\r?\n```\s*$/', '', (string)$cleaned);
        $cleaned = trim((string)$cleaned);

        if ($cleaned === '') {
            kcRespond(502, false, null, 'Local LLM ไม่ส่งข้อความกลับมา กรุณาลองใหม่อีกครั้ง');
        }
        kcRespond(200, true, ['cleaned_markdown' => $cleaned], 'ปรับปรุงภาษาไทยและจัดรูปแบบ Markdown สำเร็จ');
    }

    // ---------------------------------------------------------
    // 7. SAVE DRAFT WITHOUT PUBLISHING TO LIVE RAG (POST, Reviewer Only)
    // ---------------------------------------------------------
    if ($action === 'save_draft') {
        kcRequireCsrf();
        if (!$isReviewer) {
            kcRespond(403, false, null, 'เฉพาะผู้ดูแลระบบ (Admin/Creator) เท่านั้นที่สามารถบันทึกฉบับร่างได้');
        }
        $body = json_decode((string)file_get_contents('php://input'), true) ?: $_POST;
        $docId = intval($body['doc_id'] ?? 0);
        if ($docId <= 0) {
            kcRespond(400, false, null, 'กรุณาระบุ doc_id');
        }
        $stmt = $pdo->prepare("SELECT doc_id, title, category, revision, access_scope, source_key, status FROM dbo.AI_KNOWLEDGE_DOCS WHERE doc_id = ?");
        $stmt->execute([$docId]);
        $doc = $stmt->fetch();
        if (!$doc) {
            kcRespond(404, false, null, 'ไม่พบเอกสารที่ระบุ');
        }

        $title = mb_substr(trim((string)($body['title'] ?? $doc['title'])), 0, 255);
        $category = strtoupper(trim((string)($body['category'] ?? $doc['category'])));
        $revision = mb_substr(trim((string)($body['revision'] ?? $doc['revision'])), 0, 32);
        $accessScope = strtoupper(trim((string)($body['access_scope'] ?? $doc['access_scope'])));
        $markdown = mb_substr(trim((string)($body['extracted_markdown'] ?? '')), 0, KC_MAX_MARKDOWN_CHARS, 'UTF-8');
        $reviewNote = trim((string)($body['review_note'] ?? ''));

        if (!in_array($category, KC_ALLOWED_CATEGORIES, true)) $category = (string)$doc['category'];
        if (!in_array($accessScope, KC_ALLOWED_SCOPES, true)) $accessScope = (string)$doc['access_scope'];

        $dlpWarnings = runDlpPreScan($markdown);
        $upd = $pdo->prepare("UPDATE dbo.AI_KNOWLEDGE_DOCS SET
            title = ?, category = ?, revision = ?, access_scope = ?,
            extracted_markdown = ?, dlp_warnings_json = ?, review_note = ?
            WHERE doc_id = ?");
        $upd->execute([
            $title, $category, $revision, $accessScope,
            $markdown, json_encode($dlpWarnings, JSON_UNESCAPED_UNICODE), $reviewNote, $docId,
        ]);

        if (!empty($doc['source_key'])) {
            $dirs = kcEnsureStagingDirs();
            @file_put_contents($dirs['md'] . '/' . basename((string)$doc['source_key']) . '.md', $markdown);
        }

        writeLog($pdo, 'AI_KNOWLEDGE_SAVE_DRAFT', 'AI_KNOWLEDGE_CENTER', $docId, null, ['title' => $title, 'chars' => mb_strlen($markdown, 'UTF-8')], "Saved draft for doc #{$docId}");
        kcRespond(200, true, [
            'doc_id' => $docId,
            'dlp_warnings' => $dlpWarnings,
        ], 'บันทึกฉบับร่างเรียบร้อยแล้ว');
    }

    // ---------------------------------------------------------
    // 8. DELETE NON-APPROVED STAGING DOCUMENT (POST, Reviewer Only)
    // ---------------------------------------------------------
    if ($action === 'delete_doc') {
        kcRequireCsrf();
        if (!$isReviewer) {
            kcRespond(403, false, null, 'เฉพาะผู้ดูแลระบบ (Admin/Creator) เท่านั้นที่สามารถลบเอกสารได้');
        }
        $body = json_decode((string)file_get_contents('php://input'), true) ?: $_POST;
        $docId = intval($body['doc_id'] ?? 0);
        if ($docId <= 0) {
            kcRespond(400, false, null, 'กรุณาระบุ doc_id');
        }
        $stmt = $pdo->prepare("SELECT doc_id, title, status, raw_file_path, source_key FROM dbo.AI_KNOWLEDGE_DOCS WHERE doc_id = ?");
        $stmt->execute([$docId]);
        $doc = $stmt->fetch();
        if (!$doc) {
            kcRespond(404, false, null, 'ไม่พบเอกสารที่ระบุ');
        }
        if ($doc['status'] === 'APPROVED') {
            kcRespond(409, false, null, 'ไม่สามารถลบเอกสารที่กำลังใช้งานใน RAG ได้ กรุณากด "ถอดออกจากดัชนี AI" ก่อนลบ');
        }

        $del = $pdo->prepare("DELETE FROM dbo.AI_KNOWLEDGE_DOCS WHERE doc_id = ?");
        $del->execute([$docId]);

        $dirs = kcEnsureStagingDirs();
        if (!empty($doc['raw_file_path'])) {
            $rawTarget = $dirs['raw'] . '/' . basename((string)$doc['raw_file_path']);
            if (is_file($rawTarget)) @unlink($rawTarget);
        }
        if (!empty($doc['source_key'])) {
            $mdTarget = $dirs['md'] . '/' . basename((string)$doc['source_key']) . '.md';
            if (is_file($mdTarget)) @unlink($mdTarget);
        }

        writeLog($pdo, 'AI_KNOWLEDGE_DELETE', 'AI_KNOWLEDGE_CENTER', $docId, ['title' => $doc['title'], 'status' => $doc['status']], null, "Deleted staging doc #{$docId}: {$doc['title']}");
        kcRespond(200, true, ['doc_id' => $docId], 'ลบเอกสารออกจากคิวเรียบร้อยแล้ว');
    }

    kcRespond(400, false, null, 'ไม่รองรับ action ที่ระบุ');
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    writeErrorLog($pdo ?? null, 'AI_KNOWLEDGE_CENTER_ERROR', $e->getMessage());
    kcRespond(500, false, null, 'เกิดข้อผิดพลาดภายในระบบ AI Knowledge Center');
}
