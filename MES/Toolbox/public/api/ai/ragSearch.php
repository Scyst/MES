<?php
// Toolbox/public/api/ai/ragSearch.php
// Authenticated RAG Vector Search API endpoint (Ollama bge-m3:567m, 1024-dim).

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
date_default_timezone_set('Asia/Bangkok');

require_once __DIR__ . '/../../config.php';
require_once __DIR__ . '/../../utils/check_auth.php';
require_once __DIR__ . '/../../utils/logger.php';
require_once __DIR__ . '/ragHelper.php';

function ragJson(int $code, bool $success, $data, string $message): void {
    http_response_code($code);
    echo json_encode(['success' => $success, 'data' => $data, 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

if (!isset($_SESSION['user'])) {
    ragJson(401, false, null, 'กรุณาเข้าสู่ระบบก่อนใช้งานระบบค้นหาความรู้ RAG');
}

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $action = (string)($_GET['action'] ?? $_POST['action'] ?? ($method === 'GET' ? 'status' : 'search'));

    if ($method === 'GET' && $action === 'status') {
        $cfg = getOllamaConfig();
        $indexPath = getRagIndexPath();
        $meta = null;
        if (is_file($indexPath)) {
            $raw = json_decode((string)file_get_contents($indexPath), true);
            if (is_array($raw)) {
                $meta = [
                    'generated_at' => $raw['generated_at'] ?? null,
                    'embed_model' => $raw['embed_model'] ?? null,
                    'embed_dim' => $raw['embed_dim'] ?? null,
                    'sources' => $raw['sources'] ?? [],
                    'chunk_count' => is_array($raw['chunks'] ?? null) ? count($raw['chunks']) : 0,
                ];
            }
        }
        ragJson(200, true, [
            'provider' => $cfg['provider'],
            'chat_model' => $cfg['chat_model'],
            'embed_model' => $cfg['embed_model'],
            'embed_dim' => $cfg['embed_dim'],
            'index_ready' => $meta !== null,
            'index_meta' => $meta,
        ], 'ตรวจสอบสถานะ RAG สำเร็จ');
    }

    if ($method !== 'POST') {
        ragJson(405, false, null, 'Method Not Allowed');
    }

    $csrfHeader = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (empty($_SESSION['csrf_token']) || !hash_equals($_SESSION['csrf_token'], $csrfHeader)) {
        ragJson(403, false, null, 'CSRF Token Validation Failed.');
    }

    $input = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($input)) {
        $input = $_POST;
    }

    $query = mb_substr(trim((string)($input['query'] ?? '')), 0, 500);
    $topK = max(1, min(10, (int)($input['top_k'] ?? 4)));
    $minScore = max(0.0, min(0.99, (float)($input['min_score'] ?? 0.25)));
    $sourceFilter = isset($input['source']) ? trim((string)$input['source']) : null;

    $searchRes = searchFactoryKnowledge($query, $topK, $minScore, $sourceFilter);
    if (empty($searchRes['ok'])) {
        ragJson(502, false, $searchRes, (string)($searchRes['error'] ?? 'ค้นหา RAG ไม่สำเร็จ'));
    }

    ragJson(200, true, $searchRes, 'ค้นหาข้อมูลองค์ความรู้ด้วย RAG สำเร็จ');
} catch (Throwable $e) {
    writeErrorLog($pdo ?? null, 'RAG_SEARCH', $e->getMessage(), []);
    ragJson(500, false, null, 'เกิดข้อผิดพลาดภายในระบบ RAG');
}
