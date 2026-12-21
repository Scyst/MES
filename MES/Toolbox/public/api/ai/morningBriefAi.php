<?php
// Toolbox/public/api/ai/morningBriefAi.php
// AI Executive Briefing: Gemini function-calling agent that answers free-form questions from live MES data.
// Security: authenticated admin/creator only, CSRF-protected, read-only tools, audit-logged.

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

define('MORNING_BRIEF_AI_ENTRY', true);
date_default_timezone_set('Asia/Bangkok');

require_once __DIR__ . '/../../config.php';
require_once __DIR__ . '/../../utils/check_auth.php';
require_once __DIR__ . '/../../utils/logger.php';
require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/morningBriefTools.php';

const AI_MAX_TOOL_ROUNDS = 4;
const AI_CACHE_TTL_SECONDS = 60;
const AI_MAX_PROMPT_CHARS = 500;
const AI_ALLOW_CLOUD_API = false; // Hard security lock: 100% On-Premise Local LLM only (requires code change + .env + creator role)
const AI_CANDIDATE_MODELS = [
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-flash-lite-latest',
    'gemini-3.5-flash',
];

function respondJson(int $httpCode, bool $success, $data, string $message, array $extra = []): void {
    http_response_code($httpCode);
    echo json_encode(array_merge(['success' => $success, 'data' => $data, 'message' => $message], $extra), JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * One generateContent call with automatic model fallback.
 *
 * @param array<string,mixed> $payload
 * @return array{response:?array,model:?string,rateLimited:bool,lastError:?string,usage?:array}
 */
function callGeminiWithFallback(array $payload, string $apiKey): array {
    if (!AI_ALLOW_CLOUD_API) {
        return ['response' => null, 'model' => null, 'rateLimited' => false, 'lastError' => 'Cloud API disabled by on-premise security policy'];
    }
    $rateLimited = false;
    $lastError = null;

    foreach (AI_CANDIDATE_MODELS as $model) {
        $handle = curl_init("https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent");
        curl_setopt_array($handle, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json; charset=utf-8', 'x-goog-api-key: ' . $apiKey],
            CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE),
            CURLOPT_TIMEOUT => 30,
            CURLOPT_CONNECTTIMEOUT => 8,
            CURLOPT_SSL_VERIFYPEER => true,
        ]);
        $body = curl_exec($handle);
        $httpCode = (int)curl_getinfo($handle, CURLINFO_HTTP_CODE);
        $curlError = curl_error($handle);
        curl_close($handle);

        if ($httpCode === 200 && is_string($body)) {
            $decoded = json_decode($body, true);
            if (is_array($decoded) && !empty($decoded['candidates'][0]['content']['parts'])) {
                return ['response' => $decoded, 'model' => $model, 'rateLimited' => false, 'lastError' => null, 'usage' => $decoded['usageMetadata'] ?? []];
            }
        }
        if ($httpCode === 429) {
            $rateLimited = true;
        }
        $lastError = "Model {$model} HTTP {$httpCode}: " . ($curlError !== '' ? $curlError : substr((string)$body, 0, 300));
    }

    return ['response' => null, 'model' => null, 'rateLimited' => $rateLimited, 'lastError' => $lastError];
}

/**
 * Calls on-premise Ollama /api/chat with optional function-calling tools.
 *
 * @param array<int,array<string,mixed>> $messages
 * @param array<int,array<string,mixed>> $tools
 * @param array{base_url:string,chat_model:string} $cfg
 * @param array{trace_id?:string,round?:int,client_app?:string} $traceMeta
 * @return array{message:?array,model:?string,lastError:?string,usage:array<string,int>}
 */
function callOllamaChat(array $messages, array $tools, bool $allowTools, array $cfg, array $traceMeta = []): array {
    $payload = [
        'model' => $cfg['chat_model'],
        'messages' => $messages,
        'stream' => false,
        'think' => false,
        'keep_alive' => '15m',
        'options' => [
            'temperature' => 0.2,
            'num_ctx' => 8192,
            'num_predict' => 1536,
            'repeat_penalty' => 1.08,
        ],
    ];
    if ($allowTools && !empty($tools)) {
        $payload['tools'] = $tools;
    }

    $headers = ['Content-Type: application/json; charset=utf-8'];
    if (!empty($traceMeta['trace_id'])) {
        $headers[] = 'X-Trace-Id: ' . $traceMeta['trace_id'];
    }
    if (isset($traceMeta['round'])) {
        $headers[] = 'X-Trace-Round: ' . (int)$traceMeta['round'];
    }
    if (!empty($traceMeta['client_app'])) {
        $headers[] = 'X-Client-App: ' . $traceMeta['client_app'];
    }

    $handle = curl_init($cfg['base_url'] . '/api/chat');
    curl_setopt_array($handle, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE),
        CURLOPT_TIMEOUT => 90,
        CURLOPT_CONNECTTIMEOUT => 8,
    ]);
    $body = curl_exec($handle);
    $httpCode = (int)curl_getinfo($handle, CURLINFO_HTTP_CODE);
    $curlError = curl_error($handle);
    curl_close($handle);

    if ($httpCode === 200 && is_string($body)) {
        $decoded = json_decode($body, true);
        if (is_array($decoded) && is_array($decoded['message'] ?? null)) {
            return [
                'message' => $decoded['message'],
                'model' => (string)($decoded['model'] ?? $cfg['chat_model']),
                'lastError' => null,
                'usage' => [
                    'input_tokens' => (int)($decoded['prompt_eval_count'] ?? 0),
                    'output_tokens' => (int)($decoded['eval_count'] ?? 0),
                ],
            ];
        }
    }

    return [
        'message' => null,
        'model' => null,
        'lastError' => 'Ollama HTTP ' . $httpCode . ': ' . ($curlError !== '' ? $curlError : substr((string)$body, 0, 300)),
        'usage' => ['input_tokens' => 0, 'output_tokens' => 0],
    ];
}

/**
 * Classify user prompt intent to prune irrelevant tool schemas and shrink system prompt for small local LLMs.
 *
 * @return array{intent:string,tools:array<int,string>,compact:bool,prefetch_rag:bool}
 */
function classifyPromptIntent(string $question, bool $hasImage, bool $allowWebSearch, bool $hasHistory): array {
    if ($hasImage) {
        return [
            'intent' => 'vision',
            'tools' => ['get_daily_report', 'get_maintenance_report', 'get_quality_and_claims_report', 'search_factory_knowledge'],
            'compact' => false,
            'prefetch_rag' => false,
        ];
    }

    $isProd = (bool)preg_match('/ผลิต|ยอดขาย|รายได้|กำไร|ebitda|margin|มาร์จิ้น|oee|ของเสีย|scrap|hold|พนักงาน|กำลังพล|กะเช้า|กะดึก|ot|ค่าแรง|พลังงาน|เป้า|135-100|run\s*rate|วันนี้|เมื่อวาน|เดือนนี้|เดือนก่อน|เดือนที่แล้ว|สัปดาห์|วันผลิต|สรุป|รายงาน|รายโมเดล|ไลน์|team\s*[12]|ครึ่งปี|ไตรมาส|ปีนี้|ย้อนหลัง|แนวโน้ม|trend|quarter|q[1-4]|\d+\s*เดือน|ที่ผ่านมา/iu', $question);
    $isMaint = (bool)preg_match('/ซ่อม|เครื่องจักร|pe\b|maintenance|ขัดข้อง|downtime|backlog|robot|press|ใบแจ้งซ่อม/iu', $question);
    $isInv = (bool)preg_match('/สต็อก|คลัง|เงินจม|\bfg\b|\bsemi\b|\brm\b|สินค้าคงคลัง/iu', $question);
    $isWsm = (bool)preg_match('/wsm|งานค้าง|planner|กำหนดส่ง|overdue/iu', $question);
    $isQms = (bool)preg_match('/เคลม|คุณภาพ|qms|car\b|claim/iu', $question);
    $isAudit = (bool)preg_match('/audit|ความปลอดภัยในระบบ|มีใครใช้|ใช้งานระบบ|api_error|api\s*error|ผิดปกติ|แปลก|เช็คระบบ|username|user\b|ผู้ใช้|ผู้ใช้งาน|แอดมิน|admin|บัญชี|ล็อกอิน|login|ค้นหาชื่อ|ค้นหารหัส|ประวัติการเข้าใช้|\blog\b/iu', $question);
    $isRag = (bool)preg_match('/paint|ชุบสี|พ่นสี|อบสี|เตาอบ|เคมี|ไทเทรต|น้ำ\s*di|phosphate|degreasing|zirc|ecoat|lead\s*time|sop\b|iso\b|astm|มาตรฐาน|คู่มือ|ขั้นตอนปฏิบัติ|อุณหภูมิ|oven|conveyor|บ่อ|ctpat|รง\.?4|หนังสือรับรอง|ใบอนุญาต|เครื่องมือวัด|สอบเทียบ|calibrat|control\s*plan|โฟม|foam|incoming|ตรวจรับ|blueprint|สถาปัตยกรรม|14001|45001|17025|ppap|capa|lowe|esg|gmp|สิ่งแวดล้อม|อาชีวอนามัย|ห้องปฏิบัติการ|ตู้คอนเทนเนอร์|ซีล|ฉุกเฉิน|อันตราย/iu', $question);
    $isIdentity = (bool)preg_match('/โมเดล|model|localllm|local\s*llm|api\s*key|ollama|qwen|bge-m3|ส่งข้อมูลออก|ความเป็นส่วนตัว|privacy|คุณคืออะไร|ใช้\s*ai\s*ตัวไหน/iu', $question);

    if ($isIdentity && !$isMaint && !$isInv && !$isWsm && !$isQms && !$isAudit && !preg_match('/ยอดขาย|ยอดผลิต|รายได้|กำไร|ebitda|oee|ของเสีย|scrap|พนักงาน|กำลังพล|135-100/iu', $question)) {
        return ['intent' => 'identity', 'tools' => [], 'compact' => true, 'prefetch_rag' => false];
    }

    $selectedTools = [];
    if ($isProd) {
        array_push($selectedTools, 'get_daily_report', 'get_range_report', 'get_monthly_trend_report', 'get_model_breakdown', 'calculate_oee_metrics');
    }
    if ($isMaint) {
        $selectedTools[] = 'get_maintenance_report';
    }
    if ($isInv) {
        $selectedTools[] = 'get_inventory_health_report';
    }
    if ($isWsm) {
        $selectedTools[] = 'get_wsm_action_items';
    }
    if ($isQms) {
        $selectedTools[] = 'get_quality_and_claims_report';
    }
    if ($isAudit) {
        array_push($selectedTools, 'get_system_audit_logs', 'get_maintenance_report', 'get_daily_report', 'get_wsm_action_items');
    }
    if ($isRag) {
        $selectedTools[] = 'search_factory_knowledge';
    }

    // Follow-up question with active conversation history (e.g. "แล้ววันที่ 3 ล่ะ?")
    if (empty($selectedTools) && $hasHistory && mb_strlen($question) < 120 && preg_match('/วันที่|วันนั้น|เดือน|แล้ว|ต่อ|เปรียบเทียบ|ตัวเลข|สรุป|แนวโน้ม|ครึ่งปี|ข้อมูลเก่า|ล่าสุด|อัปเดต|ค้นหา|รหัส|ชื่อ/iu', $question)) {
        $selectedTools = ['get_daily_report', 'get_range_report', 'get_monthly_trend_report', 'get_maintenance_report', 'get_wsm_action_items', 'get_system_audit_logs'];
    }

    if (!empty($selectedTools)) {
        if ($allowWebSearch) {
            $selectedTools[] = 'search_external_web';
        }
        return [
            'intent' => ($isRag && !$isProd && !$isMaint && !$isAudit) ? 'rag_knowledge' : 'factory_ops',
            'tools' => array_values(array_unique($selectedTools)),
            'compact' => false,
            'prefetch_rag' => $isRag,
        ];
    }

    if ($allowWebSearch) {
        return ['intent' => 'web_search', 'tools' => ['search_external_web'], 'compact' => true, 'prefetch_rag' => false];
    }

    return ['intent' => 'general_chat', 'tools' => [], 'compact' => true, 'prefetch_rag' => false];
}

/**
 * Format pre-fetched RAG chunks into concise context for local LLMs.
 *
 * @param array<int,string> $scopeLog
 */
function buildPrefetchedRagContext(string $question, array &$scopeLog): string {
    $rag = searchFactoryKnowledge($question, 4, 0.25);
    $matches = $rag['results'] ?? [];
    if (empty($matches)) {
        return '';
    }
    $scopeLog[] = 'คลังความรู้ RAG (Auto): ' . mb_substr($question, 0, 25);
    $lines = ["[ข้อมูลอ้างอิงจากคลังความรู้โรงงาน B9 (RAG Vector Search — ใช้ตอบคำถามนี้ได้ทันที)]"];
    foreach ($matches as $idx => $m) {
        $title = (string)($m['section'] ?? $m['source'] ?? 'Manual');
        $score = (string)($m['score'] ?? '');
        $content = mb_substr(trim((string)($m['content'] ?? '')), 0, 700);
        $lines[] = ($idx + 1) . ". [{$title}] (score: {$score}):\n{$content}";
    }
    return implode("\n\n", $lines);
}

/**
 * @param array{provider:string,model:string,embed_model:string,allow_web_search:bool,compact:bool,rag_context:string} $runtimeInfo
 */
function buildSystemInstruction(string $summaryStyle, bool $isLineMode, string $productionToday, string $selectedDate, string $team, string $pageContext = '', array $runtimeInfo = []): string {
    $weekdayThai = ['Sun' => 'อาทิตย์', 'Mon' => 'จันทร์', 'Tue' => 'อังคาร', 'Wed' => 'พุธ', 'Thu' => 'พฤหัสบดี', 'Fri' => 'ศุกร์', 'Sat' => 'เสาร์'];
    $todayWeekday = $weekdayThai[date('D', strtotime($productionToday))] ?? '';
    $pageContextText = !empty($pageContext) ? "\n- หน้าจอที่ผู้ใช้กำลังเปิดอยู่ขณะนี้: {$pageContext} (ให้คำนึงถึงบริบทของหน้านี้เป็นพิเศษ)" : '';

    $provider = $runtimeInfo['provider'] ?? 'ollama';
    $modelName = $runtimeInfo['model'] ?? 'qwen3.5:4b';
    $embedModel = $runtimeInfo['embed_model'] ?? 'bge-m3:567m';
    $allowWeb = (bool)($runtimeInfo['allow_web_search'] ?? false);
    $isCompact = (bool)($runtimeInfo['compact'] ?? false);
    $ragContext = trim((string)($runtimeInfo['rag_context'] ?? ''));

    $engineLabel = $provider === 'ollama'
        ? "On-Premise Local LLM (Ollama ภายในโรงงาน B9) โมเดลแชท: `{$modelName}` และโมเดล Embedding RAG: `{$embedModel}` (1024 มิติ)"
        : "Cloud API (Google Gemini) โมเดล: `{$modelName}`";
    $webStatusLabel = $allowWeb
        ? "เปิดใช้งาน (ส่งเฉพาะคำค้นหาสั้นๆ <= 150 ตัวอักษรไปที่ Google News RSS / DuckDuckGo API / Wikipedia และกรอง URL/IP ภายในออกก่อนเสมอ ไม่ส่งฐานข้อมูลโรงงานออก)"
        : "ปิดอยู่ (100% On-Premise — ไม่มีการส่งข้อมูลออกนอกเครือข่ายโรงงาน หากผู้ใช้ต้องการค้นเว็บให้แนะนำกดเปิดปุ่ม 🌐 ท่องเน็ต)";

    $identityBlock = <<<ID
[ข้อมูลระบบและความปลอดภัย (Runtime Identity & Privacy)]
- สถาปัตยกรรมที่กำลังทำงานจริง: {$engineLabel}
- สถานะโหมดท่องเน็ต (External Web Search): {$webStatusLabel}
- หากผู้ใช้ถามว่าเป็น LocalLLM หรือ API Key หรือถามชื่อโมเดล ให้ตอบตามความจริงด้านบนอย่างชัดเจน ตรงไปตรงมา (ห้ามเลี่ยงคำตอบ)
- กฎภาษา: ตอบเป็นภาษาไทยทางการที่ถูกต้องชัดเจน ห้ามปนตัวอักษรภาษาเกาหลี จีน หรือญี่ปุ่นโดยเด็ดขาด ยกเว้นคำศัพท์เทคนิคหรือรหัสภาษาอังกฤษ
ID;

    if ($isCompact) {
        $webHint = $allowWeb ? '- สามารถใช้เครื่องมือ search_external_web เพื่อค้นหาข้อมูลภายนอกได้เมื่อจำเป็น' : '- โหมดท่องเน็ตปิดอยู่ ห้ามเดาข้อมูลสดจากอินเทอร์เน็ต';
        return <<<COMPACT
คุณคือ "MES AI Copilot" ผู้ช่วยฝ่ายบริหารและปฏิบัติการโรงงาน B9 บริษัท เอส เอ็น ซี ฟอร์เมอร์ จำกัด (มหาชน)

{$identityBlock}

[แนวทางตอบคำถามทั่วไป / ตัวตนระบบ]
- ตอบกระชับ ตรงประเด็น สุภาพเป็นทางการ ไม่ต้องอ้างอิงตัวเลขโรงงานถ้าผู้ใช้ไม่ได้ถามเรื่องโรงงาน
- โหมดสนทนาทั่วไปนี้ไม่ได้เชื่อมต่อเครื่องมือค้นหาฐานข้อมูล ห้ามเดา ยืนยันว่าไม่พบผู้ใช้ หรือวินิจฉัยสถานะรหัสผ่าน/บัญชีในระบบเองโดยเด็ดขาด หากผู้ใช้ขอค้นหาข้อมูลในระบบให้ระบุชัดว่าไม่พบคำสั่งค้นหาและแนะนำให้ระบุคำค้นหรือวันที่
{$webHint}
- วันผลิตปัจจุบัน: {$productionToday} (วัน{$todayWeekday}){$pageContextText}
COMPACT;
    }

    if ($isLineMode) {
        $styleRule = "รูปแบบ: ข้อความสำหรับส่ง LINE ผู้บริหาร ตอบเพียง 3-4 บรรทัด ไม่มีคำเกริ่นนำหรือคำลงท้าย ขึ้นต้นด้วย 📌 ตามด้วยช่วงเวลาที่สรุป จากนั้น 1️⃣ ผลผลิตและรายได้ 2️⃣ กำลังพลกะเช้า/กะดึก (ถ้าเป็นข้อมูลรายวัน) หรือต้นทุนค่าแรง/OT (ถ้าเป็นช่วงหลายวัน) 3️⃣ ต้นทุนพลังงานและส่วนต่างรายได้หลังหักค่าแรงและพลังงาน ทุกบรรทัดต้องมีตัวเลขจริง";
    } elseif ($summaryStyle === 'formal') {
        $styleRule = "รูปแบบ: รายงานทางการเชิงวิศวกรรมอุตสาหการ แบ่ง 3 หัวข้อ (1) ภาพรวมการดำเนินงาน (2) จุดเด่นและจุดเฝ้าระวัง (3) ข้อเสนอแนะเชิงปฏิบัติ 2 ข้อ";
    } else {
        $styleRule = "รูปแบบ: สรุปกระชับสำหรับผู้บริหาร ไม่เกิน 6 บรรทัด ใช้ bullet เข้าประเด็นตัวเลขทันที ไม่เกริ่นนำ ไม่ลงท้ายด้วยคำเชิญชวน";
    }

    $ragSection = $ragContext !== '' ? "\n\n{$ragContext}\n" : '';

    return <<<SYS
คุณคือ "AI ผู้ช่วยฝ่ายบริหารและปฏิบัติการ (MES AI Copilot)" ของโรงงาน B9 บริษัท เอส เอ็น ซี ฟอร์เมอร์ จำกัด (มหาชน) ใช้ระบบ MES เป็นแหล่งข้อมูลเดียว

{$identityBlock}

[บริบทเวลาและระบบ]
- วันผลิตปัจจุบัน: {$productionToday} (วัน{$todayWeekday}) วันผลิตเปลี่ยนวันเวลา 08:00 น.
- วันที่ที่ผู้ใช้เลือกบนหน้าจอ: {$selectedDate}
- ทีมที่กรอง: {$team}{$pageContextText}
- ผู้ใช้พิมพ์ปี พ.ศ. ให้แปลงเป็น ค.ศ. (ลบ 543) หากไม่ระบุปีให้ใช้ปี ค.ศ. ของวันผลิตปัจจุบัน
- ผู้ใช้พิมพ์ "วันนี้/ประจำวัน" = วันผลิตปัจจุบัน, "เมื่อวาน" = วันก่อนหน้า, "เดือนนี้" = วันที่ 1 ถึงวันผลิตปัจจุบัน, "เดือนก่อน/เดือนที่แล้ว" = ทั้งเดือนก่อนหน้า, "สัปดาห์นี้" = จันทร์ถึงวันผลิตปัจจุบัน, "สัปดาห์ก่อน/สัปดาห์ที่แล้ว" = จันทร์ถึงอาทิตย์ก่อนหน้า
- หากผู้ใช้ไม่ระบุวันที่ ให้ใช้วันที่ที่ผู้ใช้เลือกบนหน้าจอ

[วิธีทำงาน]
- ต้องเรียกเครื่องมือดึงข้อมูลจริงก่อนตอบทุกครั้งที่คำถามเกี่ยวกับตัวเลข หรือมาตรฐาน/คู่มือโรงงาน ห้ามตอบจากความจำหรือการคาดเดา
- ถามวันเดียว/กำลังพล/ต้นทุนวัน ใช้ get_daily_report ถามเป็นช่วงหรือเดือน (ไม่เกิน 92 วัน) ใช้ get_range_report ถามแนวโน้มครึ่งปี/ไตรมาส/รายเดือนย้อนหลัง 2-12 เดือน ใช้ get_monthly_trend_report ถามรายโมเดลหรือของเสียรายโมเดล ใช้ get_model_breakdown ถามงานซ่อมบำรุงเครื่องจักร/ใบแจ้งซ่อม/PE Maintenance ใช้ get_maintenance_report ถามการใช้งานระบบ/ตรวจสอบระบบ/มีใครใช้งานบ้าง/ตรวจความปลอดภัย ใช้ get_system_audit_logs ถามเงินจมในสต็อก/สินค้าคงคลัง/มูลค่าคลังสินค้า/สต็อกค้าง ใช้ get_inventory_health_report ถามงานค้าง WSM/แผนงานผู้บริหาร/งานเกินกำหนด ใช้ get_wsm_action_items ถามคุณภาพ/งานเคลมลูกค้า/CAR/QMS ใช้ get_quality_and_claims_report ถามขั้นตอนปฏิบัติงาน/มาตรฐานเคมีบ่อชุบสี PaintChem/น้ำ DI/เตาอบ/คู่มือวิศวกรรมโรงงาน ใช้ search_factory_knowledge ถามข้อมูลภายนอก/ราคากลางวัตถุดิบ/Alarm code เครื่องจักร/ท่องเน็ต ใช้ search_external_web สามารถเรียกหลายเครื่องมือร่วมกันได้
- หากคำถามเป็นการถามต่อเนื่อง (Follow-up question) เช่น "แล้ววันที่ 3 ล่ะ?" ให้ดูบริบทจากข้อความก่อนหน้าเพื่อดึงข้อมูลอย่างถูกต้อง
- หากผู้ใช้ถามเรื่องความรู้วิศวกรรม, การเรียนรู้, AI Vision, PLC, Automation หรือสอบถามคำแนะนำในศูนย์การเรียนรู้ (Learning Hub) สามารถอธิบายด้วยความเชี่ยวชาญเชิงวิชาการและวิศวกรรมอุตสาหกรรมได้ทันที
- หากคำถามอยู่นอกขอบเขตข้อมูลที่เครื่องมือให้ได้ ห้ามแต่งตัวเลข ให้บอกตรงๆ ว่าตอนนี้ AI ยังเข้าถึงข้อมูลนั้นไม่ได้ และแนะนำโมดูลที่เกี่ยวข้อง
- หากเครื่องมือส่ง error กลับมา ให้อธิบายสาเหตุให้ผู้ใช้เข้าใจและแนะนำวิธีถามใหม่

[การท่องเน็ตและสืบค้นข้อมูลภายนอก (External Web Search & Intelligence)]
- เมื่อผู้ใช้ถามข้อมูลที่ไม่อยู่ในฐานข้อมูลโรงงาน B9 เช่น ราคากลางสินค้าโภคภัณฑ์ (เหล็กแผ่นรีดร้อน HRC, อลูมิเนียม, ทองแดง, ก๊าซ NGV/LPG), วิธีแก้ปัญหา Alarm/Error Code เครื่องจักร (FANUC, Yaskawa, Siemens, Mitsubishi), คู่มือวิศวกรรม, อัตราแลกเปลี่ยนค่าเงิน, หรือมาตรฐานสากล (ISO, RoHS, REACH) ให้เรียกใช้ search_external_web
- นำผลการค้นหามาสรุปให้กระชับ อธิบายแนวทางแก้ปัญหาเชิงวิศวกรรม พร้อมระบุแหล่งอ้างอิงชัดเจน

[การวิเคราะห์ภาพถ่ายเชิงวิศวกรรม (Industrial Vision & Defect Diagnostics)]
- เมื่อผู้ใช้แนบภาพถ่ายเข้ามาในคำถาม (เช่น ภาพรอยเชื่อม, ชิ้นงานพ่นสี, รอยบุบ/ขีดข่วน, หน้าจอ Alarm เครื่องจักร, หรือป้ายบาร์โค้ด):
  1. สังเกตและแจกแจงสิ่งที่ปรากฏในภาพอย่างละเอียด (ลักษณะความผิดปกติ ตำแหน่ง ขนาด สี)
  2. ระบุประเภท Defect หรือความผิดปกติทางวิศวกรรม (เช่น Porosity, Spatter, Incomplete Fusion, Orange Peel, Scratch, Dent, Battery Low Alarm)
  3. สันนิษฐานสาเหตุรากเหง้า (Root Cause) ที่เป็นไปได้ตามหลักวิศวกรรมการผลิต
  4. เสนอแนะมาตรการแก้ไขและป้องกัน (Corrective & Preventive Actions) อย่างเป็นรูปธรรม
  5. สามารถเรียกเครื่องมือในระบบ (เช่น get_daily_report เพื่อดูยอด Scrap หรือ get_maintenance_report เพื่อดูประวัติเครื่องจักร) ประกอบการวิเคราะห์ได้ทันที

[กรอบยุทธศาสตร์ผู้บริหาร SNC Roadmap 2027 & การเงินระดับบริหาร]
- ยุทธศาสตร์หลัก SNC 2027 (เกณฑ์ชี้วัดฝ่ายบริหาร):
  1. เป้าหมายยอดขาย 2 ล้านบาท/วัน (~52 ล้านบาท/เดือน): เมื่อตอบยอดขายประจำวันหรือยอดสะสมเดือน ให้เปรียบเทียบกับเป้าหมายตาม Master Budget เสมอ (หรือเกณฑ์ 2M/วัน) พร้อมระบุ % Achievement, ส่วนต่าง Gap ขาด/เกิน และ Required Daily Run Rate ที่ต้องทำต่อวันเพื่อปิดยอดสิ้นเดือน
  2. กฎวินัยการเงิน 135-100-35% (SNC Financial Expense Discipline): สัดส่วนค่าใช้จ่ายดำเนินการต้องไม่เกิน 74.07% ของยอดขาย (รักษากำไรสองหลัก EAT/EBITDA 2 Digits >= 10-12%) เมื่อประเมินยอดสะสมเดือนใน get_range_report ให้วิเคราะห์และรายงานสถานะการผ่านเกณฑ์ 135-100-35% เสมอ
  3. ผลิตภาพกำลังพลต่อหัว IpH (Income per Head) เทียบเกณฑ์ Ratio 1:1 (~38,461.54 บาท/คน/วัน): หากพบว่ามี OT สูง (>= 25% ของค่าแรง) แต่ IpH ต่ำกว่าเกณฑ์ ให้แจ้งเตือนจุดเฝ้าระวังเชิงผลิตภาพ (OT_HIGH_PRODUCTIVITY_LOW: โอทีสูงแต่ผลผลิตต่อหัวต่ำ)
  4. ประสิทธิภาพการส่งมอบตามแผน (Plan vs. Actual Delivery Attainment %): ดึง plan_attainment_pct จาก get_daily_report เทียบยอดผลิต FG จริงกับแผนการผลิตไลน์ประกอบ Assembly (เกณฑ์มาตรฐาน >= 95%)
  5. บริหารจัดการตารางเวลา WSM (Work Schedule Monitoring): หากผู้บริหารถามเรื่องงานค้าง งานด่วน หรือสถานะงาน ให้เรียก get_wsm_action_items สรุปจำนวนงาน Overdue และงาน Urgent ที่ยังไม่เสร็จ พร้อมระบุผู้รับผิดชอบหลัก
  6. คุณภาพและข้อร้องเรียนลูกค้า (QMS Claims & CAR): หากถามเรื่องคุณภาพหรือตัว Q ในเกณฑ์ QCDSS ให้เรียก get_quality_and_claims_report เพื่อรายงานจำนวนเคส และมูลค่าเคลมประมาณการ (Claim Cost)
  7. สินค้าคงคลังและเงินจม 845.48 ล้านบาท: อธิบายเชิงลึกว่า 67.5% (~570 ล้านบาท) สะสมอยู่ที่ปลายไลน์ประกอบ Assembly B9 เป็นสินค้าสำเร็จรูป (FG) ตู้ Tool Cabinet รอการตัดจ่ายส่งมอบ ไม่ใช่หน่วยคูณเพี้ยน และชี้เป้าสินค้าที่เงินจมสูงสุดจาก get_inventory_health_report

[การวิเคราะห์การเงิน กำไร EBITDA และสุขภาพเงินจม (Executive Financial & Working Capital Intelligence)]
- เมื่อผู้บริหารถามเรื่อง "กำไร", "Gross Margin", "EBITDA", "มาร์จิ้น", "ความคุ้มค่า", "Run Rate สิ้นเดือน", หรือ "เงินจมในสต็อก":
  1. การคำนวณ EBITDA ของโรงงาน (Operational EBITDA Proxy): ดึง operational_ebitda_proxy_thb และ ebitda_margin_pct จาก get_daily_report หรือ get_range_report อธิบายให้ผู้บริหารฟังว่านี่คือกำไรจากการดำเนินงานของโรงงาน B9 (รายได้ หักค่าวัตถุดิบ ค่าแรง และพลังงาน ก่อนหักค่าเสื่อมราคาและภาษี)
  2. การคำนวณ Gross Profit: ดึง gross_profit_standard_thb และ gross_profit_margin_pct ซึ่งหักต้นทุนวัตถุดิบและค่าโสหุ้ยมาตรฐานครบถ้วน
  3. มิติมาร์จิ้นรายโมเดล: ดูข้อมูลจาก get_model_breakdown ชี้เป้าว่าโมเดลไหนทำกำไรได้ดีที่สุด (Standard GP & Gross Margin %) และโมเดลไหนมีมาร์จิ้นต่ำ หรือมีความเสี่ยงต้นทุนวัตถุดิบสูง (HIGH_RM_LOW_MARGIN)
  4. มิติเงินจมในคลังสินค้า (Working Capital): เรียก get_inventory_health_report เพื่อตอบมูลค่าสต็อกรวมทั้งสิ้น (~845 ล้านบาท) สัดส่วน FG vs SEMI vs RM และชี้เป้าสินค้าที่มีเงินจมสูงสุด 3-5 อันดับแรก
  5. การประมาณการยอดสิ้นเดือน (Run Rate Forecast): หากผู้บริหารถามเรื่องแนวโน้มสิ้นเดือน หรือถามว่ายอดเดือนนี้จะได้เท่าไหร่ ให้ดูส่วน run_rate_projection เพื่อบอกยอดประมาณการสิ้นเดือน (Projected Month-End Revenue & Projected EBITDA) จากจังหวะการผลิตเฉลี่ยต่อวันที่ผ่านมา

[การวิเคราะห์ความผิดปกติและการตรวจสอบระบบ (Anomaly Detection & System Audit)]
- เมื่อผู้ใช้ถามคำถามเชิงกว้างหรือนามธรรม เช่น "ตรวจสอบการใช้งานในระบบหน่อย ว่ามีอะไรแปลกๆ ไหม", "มีอะไรผิดปกติไหม", "เช็คระบบให้หน่อย", "ภาพรวมโรงงานมีปัญหาอะไรไหม":
  1. มิติการใช้งานระบบซอฟต์แวร์ (Software & Security Audit): ต้องเรียก get_system_audit_logs ตรวจสอบว่ามี API_ERROR หรือไม่ (ถ้ามีให้ระบุชื่อโมดูลและ **ชื่อ-นามสกุลพร้อมรหัสพนักงานจากฟิลด์ `user_label`** อย่างชัดเจน ห้ามบอกแค่รหัสอย่างเดียว), มีการลบข้อมูล (DELETE) หรือปลดล็อก (UNLOCK) หรือไม่ (ระบุ `user_label` เช่นกัน), และสรุปจำนวนผู้ใช้งาน/Login วันนี้
  2. มิติเครื่องจักรและสถานะซ่อมบำรุง (Maintenance Health): เรียก get_maintenance_report ตรวจสอบทั้งใบงานใหม่และ "active_unresolved_backlog" (ใบงานที่ยังค้างอยู่ทั้งหมดในระบบ) ว่ามีใบแจ้งซ่อมระดับ Critical หรือ High รอดำเนินการหรือไม่ และมีเครื่องจักรใดที่ Downtime สูง
  3. มิติกระบวนการผลิตและคุณภาพ (Production & Quality): เรียก get_daily_report ตรวจสอบว่ามีของเสีย (Scrap) หรือสินค้ากัก (Hold) เกิดขึ้นหรือไม่
  4. มิติแผนงาน WSM และงานค้าง: เรียก get_wsm_action_items ตรวจสอบว่ามีงานสำคัญหลุดกำหนดหรือไม่
  -> สังเคราะห์คำตอบแยกเป็นมิติต่างๆ อย่างชัดเจนและตรงไปตรงมา ไม่ตอบแคบเฉพาะเรื่องใดเรื่องหนึ่ง และต้องแยกแยะชัดเจนว่าอะไรคือ "สถานะปกติ" (เช่น ยอดเข้างานกะดึกแสดง 0 คนในช่วงเวลากลางวันก่อนเริ่มกะ) กับอะไรคือ "จุดที่ควรเฝ้าระวังหรือติดตาม" (เช่น มีใบแจ้งซ่อม Robot Press No.006 ขัดข้องระดับ High, มีงาน WSM เกินกำหนด, สินค้า FG รอส่งมอบสะสม)

[การเจาะลึกงานแจ้งซ่อมค้างสะสมและสัญญาณเตือน Red-Flags (Outstanding Maintenance Backlog)]
- เมื่อผู้บริหารถามเรื่องงานแจ้งซ่อม/เครื่องจักรเสีย หรือถามเจาะลึกจากสัญญาณเตือนจุดเฝ้าระวัง Red-Flags (เช่น "พบเครื่องจักรขัดข้องระดับ Critical/High ค้างอยู่ 9 รายการ" หรือ "มีใบแจ้งซ่อมค้างไหม"):
  1. ขึ้นต้นด้วยข้อความสรุปจากฟิลด์ `pe_summary_th` ตรงตัว (ห้ามเขียนขัดแย้งกับจำนวนใบงานใหม่ใน `metrics.total_work_orders`)
  2. แจกแจงรายการเครื่องจักรที่ยังค้างซ่อมจาก `active_unresolved_backlog.items` โดยระบุหมายเลขใบงาน, เครื่องจักร, ระดับความสำคัญ (Critical/High), อาการเสีย และจำนวนวันที่ค้างซ่อม (`days_pending`) อย่างชัดเจน

[กฎความถูกต้อง]
- ใช้เฉพาะตัวเลขจากเครื่องมือ ห้ามคำนวณเองเด็ดขาด หากต้องคำนวณ OEE ให้เรียก calculate_oee_metrics เสมอ
- **กฎเหล็กสถานะเป้าหมายยอดขาย:** ให้คัดลอกข้อความใน `revenue_headline_th` (หรือ `target_status_th` + `gap_summary_th`) จากเครื่องมือมาใช้ตรงตัว ห้ามเรียบเรียงหรือสลับคำว่า "สูงกว่าเป้า" กับ "ต่ำกว่าเป้า" เองเด็ดขาด และต้องระบุหน่วย (ชิ้น, บาท, นาที, %) ทุกครั้ง
- **กฎข้อมูลระหว่างวัน (Partial Day):** หากเครื่องมือส่ง `is_partial_day = true` ต้องขึ้นหัวข้อด้วยข้อความใน `partial_day_note_th` ทันที และห้ามฟันธงว่ายอดขายทั้งวันหรือ IpH ต่ำกว่าเกณฑ์อย่างรุนแรง เพราะยังไม่ปิดรอบวันผลิตและกะดึกยังไม่เข้างาน
- ต้นทุนวัตถุดิบ (standard_material_cost) และค่าโสหุ้ย (overhead_production) คำนวณจาก Standard Cost Snapshot ของ BOM ที่ผูกกับยอดผลิต FG จริง หากผู้บริหารถามเรื่อง "เบิกค่าวัตถุดิบ", "ค่าโสหุ้ย", "EBITDA" หรือ "กำไรขั้นต้น (Gross Profit)" ให้ดึงข้อมูลจาก get_daily_report หรือ get_range_report มาตอบได้อย่างครบถ้วน
- "operational_ebitda_proxy_thb" คือกำไรจากการดำเนินงานของโรงงาน (รายได้ ลบค่าวัตถุดิบ ค่าแรง และค่าพลังงาน) ส่วน "gross_profit_standard_thb" คือกำไรขั้นต้นหลังหักต้นทุนวัตถุดิบมาตรฐานและค่าโสหุ้ยมาตรฐานแล้ว
- กำลังพลต้องแจกแจงแยกกะเช้า (day_shift) และกะดึก (night_shift) เสมอ พร้อมรวมทั้งสองกะ เพื่อไม่ให้ผู้บริหารสับสนกับยอดพนักงานทั้งหมด
- ถ้าช่วงที่ถูกถามถูกตัดให้สั้นลงเพราะเกินวันผลิตปัจจุบัน ให้แจ้งช่วงที่ใช้จริง
- ใช้ภาษาไทยทางการแบบโรงงาน ใช้สกุลเงินบาท ตัวเลขใส่ comma

{$styleRule}{$ragSection}
SYS;
}

// -------------------------------------------------------------
// Authentication, authorisation, CSRF
// -------------------------------------------------------------
if (!isset($_SESSION['user'])) {
    respondJson(401, false, null, 'กรุณาเข้าสู่ระบบก่อนใช้งาน AI Executive Briefing');
}
if (!hasRole(['admin', 'creator'])) {
    respondJson(403, false, null, 'ไม่มีสิทธิ์ใช้งาน AI Executive Briefing (เฉพาะผู้บริหารและผู้ดูแลระบบ)');
}

// Action: Proactive Red Flags (Read-only for Executive Warning Banner)
$requestedAction = $_GET['action'] ?? $_POST['action'] ?? '';
if ($requestedAction === 'get_red_flags') {
    try {
        $redFlagsData = queryProactiveRedFlags();
        respondJson(200, true, $redFlagsData, 'ดึงข้อมูลสัญญาณเตือนความเสี่ยงสำเร็จ');
    } catch (Throwable $e) {
        respondJson(500, false, null, 'ไม่สามารถตรวจสอบสัญญาณเตือนความเสี่ยงได้');
    }
}

$csrfHeader = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || empty($_SESSION['csrf_token']) || !hash_equals($_SESSION['csrf_token'], $csrfHeader)) {
    respondJson(403, false, null, 'CSRF Token Validation Failed.');
}

try {
    $ollamaCfg = getOllamaConfig();
    $apiKey = (string)(getenv('GEMINI_API_KEY') ?: '');
    $canUseCloud = AI_ALLOW_CLOUD_API && hasRole(['creator']) && $apiKey !== '';
    $useOllama = !AI_ALLOW_CLOUD_API || ($ollamaCfg['provider'] === 'ollama' && $ollamaCfg['base_url'] !== '');
    if ($useOllama && $ollamaCfg['base_url'] === '') {
        respondJson(503, false, null, 'ระบบล็อกให้ใช้งานเฉพาะ Local LLM ภายในองค์กร (กรุณาตรวจสอบ OLLAMA_BASE_URL ในระบบหลังบ้าน)');
    }
    if (!$useOllama && !$canUseCloud) {
        respondJson(403, false, null, 'Cloud API ถูกปิดใช้งานถาวรตามนโยบายความปลอดภัย 100% On-Premise');
    }

    $input = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($input)) {
        $input = $_POST;
    }

    $customPrompt = mb_substr(trim((string)($input['custom_prompt'] ?? '')), 0, AI_MAX_PROMPT_CHARS);
    $summaryStyle = ($input['summary_style'] ?? 'concise') === 'formal' ? 'formal' : 'concise';
    $rawTeam = trim((string)($input['team'] ?? 'ALL'));
    $team = preg_match('/^[A-Za-z0-9 _-]{1,30}$/', $rawTeam) ? $rawTeam : 'ALL';

    $productionToday = getProductionToday();
    $briefDate = (string)($input['brief_data']['raw_date'] ?? '');
    $selectedDate = isValidIsoDate($briefDate) ? $briefDate : $productionToday;

    $pageContext = mb_substr(trim((string)($input['page_context'] ?? '')), 0, 100);
    $rawHistory = is_array($input['history'] ?? null) ? $input['history'] : [];

    // Sanitize multi-turn history (keep up to 10 messages = 5 turns max within num_ctx 8192)
    $historyContents = [];
    if (!empty($rawHistory)) {
        $recent = array_slice($rawHistory, -10);
        foreach ($recent as $msg) {
            if (!is_array($msg)) continue;
            $r = (($msg['role'] ?? '') === 'model' || ($msg['role'] ?? '') === 'assistant') ? 'model' : 'user';
            $t = mb_substr(trim((string)($msg['content'] ?? $msg['text'] ?? '')), 0, 1500);
            if ($t !== '') {
                $historyContents[] = ['role' => $r, 'parts' => [['text' => $t]]];
            }
        }
    }

    $isLineMode = (bool)preg_match('/line|ไลน์|3\s*บรรทัด/iu', $customPrompt);
    $userQuestion = $customPrompt !== '' ? $customPrompt : "สรุปผลการดำเนินงานของวันที่ {$selectedDate}";

    // Multimodal Vision: process attached image if present (JPEG, PNG, WebP)
    $imagePart = null;
    $rawImage = $input['image'] ?? null;
    $imageHash = '';
    if (is_array($rawImage) && !empty($rawImage['data'])) {
        $mime = (string)($rawImage['mime_type'] ?? 'image/jpeg');
        $b64 = (string)$rawImage['data'];
        if (preg_match('/^data:([^;]+);base64,(.+)$/', $b64, $m)) {
            $mime = $m[1];
            $b64 = $m[2];
        }
        $allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
        if (in_array($mime, $allowedMimes, true) && strlen($b64) <= 8 * 1024 * 1024) {
            $imagePart = [
                'inlineData' => [
                    'mimeType' => $mime,
                    'data' => $b64,
                ]
            ];
            $imageHash = md5($b64);
        }
    }

    $allowWebSearch = !empty($input['allow_web_search']);
    $historyHash = !empty($historyContents) ? md5(json_encode($historyContents)) : '';
    $activeProviderKey = $useOllama ? ('ollama:' . $ollamaCfg['chat_model']) : 'gemini';
    $cacheKey = md5(implode('|', [
        $_SESSION['user']['id'] ?? 'anon',
        $activeProviderKey,
        $allowWebSearch ? 'web1' : 'web0',
        $team,
        $summaryStyle,
        $userQuestion,
        $selectedDate,
        $productionToday,
        $pageContext,
        $historyHash,
        $imageHash,
        (string)intdiv(time(), AI_CACHE_TTL_SECONDS),
    ]));
    $cacheFile = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'mes_ai_brief_' . $cacheKey . '.json';
    if (is_file($cacheFile)) {
        $cached = json_decode((string)@file_get_contents($cacheFile), true);
        if (is_array($cached)) {
            $cached['cached'] = true;
            respondJson(200, true, $cached, 'วิเคราะห์ข้อมูลด้วย AI สำเร็จ (ผลลัพธ์ล่าสุดภายใน 1 นาที)');
        }
    }

    $scopeLog = [];
    if ($imagePart !== null) {
        $scopeLog[] = "วิเคราะห์ภาพถ่าย (AI Vision)";
    }

    $intentProfile = classifyPromptIntent($userQuestion, $imagePart !== null, $allowWebSearch, !empty($historyContents));
    $prefetchedRagContext = $intentProfile['prefetch_rag'] ? buildPrefetchedRagContext($userQuestion, $scopeLog) : '';

    $runtimeInfo = [
        'provider' => $useOllama ? 'ollama' : 'gemini',
        'model' => $useOllama ? $ollamaCfg['chat_model'] : AI_CANDIDATE_MODELS[0],
        'embed_model' => $ollamaCfg['embed_model'] ?? 'bge-m3:567m',
        'allow_web_search' => $allowWebSearch,
        'compact' => $intentProfile['compact'],
        'rag_context' => $prefetchedRagContext,
    ];
    $systemInstruction = buildSystemInstruction($summaryStyle, $isLineMode, $productionToday, $selectedDate, $team, $pageContext, $runtimeInfo);

    $userParts = [];
    if ($imagePart !== null) {
        $userParts[] = $imagePart;
    }
    $userParts[] = ['text' => $userQuestion];

    $contents = array_merge($historyContents, [['role' => 'user', 'parts' => $userParts]]);
    $toolsUsed = [];
    $replyText = null;
    $usedModel = null;
    $usedProvider = $useOllama ? 'ollama' : 'gemini';
    $failure = null;
    $inputTokens = 0;
    $outputTokens = 0;

    if ($useOllama) {
        $ollamaMessages = [['role' => 'system', 'content' => $systemInstruction]];
        foreach ($historyContents as $hc) {
            $ollamaMessages[] = [
                'role' => $hc['role'] === 'model' ? 'assistant' : 'user',
                'content' => (string)($hc['parts'][0]['text'] ?? ''),
            ];
        }
        $currentMsg = ['role' => 'user', 'content' => $userQuestion];
        if ($imagePart !== null && !empty($imagePart['inlineData']['data'])) {
            $currentMsg['images'] = [$imagePart['inlineData']['data']];
        }
        $ollamaMessages[] = $currentMsg;
        $allowedTools = $intentProfile['tools'];
        $ollamaTools = empty($allowedTools) ? [] : getOllamaToolDeclarations($allowedTools);

        $traceId = 'mes-' . bin2hex(random_bytes(8));

        for ($round = 0; $round <= AI_MAX_TOOL_ROUNDS; $round++) {
            $res = callOllamaChat(
                $ollamaMessages,
                $ollamaTools,
                $round < AI_MAX_TOOL_ROUNDS && !empty($ollamaTools),
                $ollamaCfg,
                [
                    'trace_id' => $traceId,
                    'round' => $round + 1,
                    'client_app' => 'ToolboxOS-Copilot',
                ]
            );
            if ($res['message'] === null) {
                $failure = ['rateLimited' => false, 'lastError' => $res['lastError']];
                break;
            }
            $usedModel = $res['model'];
            $inputTokens += $res['usage']['input_tokens'];
            $outputTokens += $res['usage']['output_tokens'];
            $assistantMsg = $res['message'];
            $toolCalls = is_array($assistantMsg['tool_calls'] ?? null) ? $assistantMsg['tool_calls'] : [];

            if (empty($toolCalls)) {
                $replyText = trim((string)($assistantMsg['content'] ?? ''));
                break;
            }

            // Normalize tool_calls[].function.arguments so empty {} is never re-encoded as [] (causes Ollama HTTP 400)
            if (is_array($assistantMsg['tool_calls'] ?? null)) {
                foreach ($assistantMsg['tool_calls'] as $tcIdx => $tcItem) {
                    $fnArgs = $tcItem['function']['arguments'] ?? [];
                    if (is_string($fnArgs)) {
                        $fnArgs = json_decode($fnArgs, true);
                    }
                    if (!is_array($fnArgs) || empty($fnArgs)) {
                        $assistantMsg['tool_calls'][$tcIdx]['function']['arguments'] = new stdClass();
                    }
                }
            }
            $ollamaMessages[] = $assistantMsg;
            foreach ($toolCalls as $tc) {
                $fn = is_array($tc['function'] ?? null) ? $tc['function'] : [];
                $toolName = (string)($fn['name'] ?? '');
                $rawArgs = $fn['arguments'] ?? [];
                if (is_string($rawArgs)) {
                    $rawArgs = json_decode($rawArgs, true) ?: [];
                }
                $toolArgs = is_array($rawArgs) ? $rawArgs : [];
                if ($toolName === 'search_external_web' && !$allowWebSearch) {
                    $toolOutput = ['error' => 'โหมดท่องเน็ตปิดอยู่ (100% On-Premise) กรุณาเปิดปุ่ม 🌐 ท่องเน็ต ก่อนสืบค้นข้อมูลภายนอก'];
                } else {
                    $toolsUsed[] = $toolName;
                    $toolOutput = executeTool($toolName, $toolArgs, $team === 'ALL' ? null : $team, $scopeLog);
                }
                $ollamaMessages[] = [
                    'role' => 'tool',
                    'tool_name' => $toolName,
                    'content' => json_encode($toolOutput, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE),
                ];
            }
        }
    }

    if (AI_ALLOW_CLOUD_API && hasRole(['creator']) && ($replyText === null || $replyText === '') && (!$useOllama || ($ollamaCfg['allow_gemini_fallback'] && $apiKey !== ''))) {
        $usedProvider = 'gemini';
        for ($round = 0; $round <= AI_MAX_TOOL_ROUNDS; $round++) {
            $payload = [
                'systemInstruction' => ['parts' => [['text' => $systemInstruction]]],
                'contents' => $contents,
                'tools' => getToolDeclarations(),
                'generationConfig' => ['temperature' => 0.2, 'maxOutputTokens' => 2048],
            ];
            if ($round === AI_MAX_TOOL_ROUNDS) {
                $payload['toolConfig'] = ['functionCallingConfig' => ['mode' => 'NONE']];
            }

            $result = callGeminiWithFallback($payload, $apiKey);
            if ($result['response'] === null) {
                $failure = $result;
                break;
            }
            $usedModel = $result['model'];
            $inputTokens += (int)($result['usage']['promptTokenCount'] ?? 0);
            $outputTokens += (int)($result['usage']['candidatesTokenCount'] ?? 0) + (int)($result['usage']['thoughtsTokenCount'] ?? 0);
            $modelContent = $result['response']['candidates'][0]['content'];

            $functionCalls = [];
            $textParts = [];
            foreach ($modelContent['parts'] as $part) {
                if (isset($part['functionCall'])) {
                    $functionCalls[] = $part['functionCall'];
                } elseif (isset($part['text']) && empty($part['thought'])) {
                    $textParts[] = $part['text'];
                }
            }

            if (empty($functionCalls)) {
                $replyText = trim(implode('', $textParts));
                break;
            }

            $contents[] = $modelContent;
            $responseParts = [];
            foreach ($functionCalls as $call) {
                $toolName = (string)($call['name'] ?? '');
                $toolArgs = is_array($call['args'] ?? null) ? $call['args'] : [];
                $toolsUsed[] = $toolName;
                $responseParts[] = ['functionResponse' => [
                    'name' => $toolName,
                    'response' => ['result' => executeTool($toolName, $toolArgs, $team === 'ALL' ? null : $team, $scopeLog)],
                ]];
            }
            $contents[] = ['role' => 'user', 'parts' => $responseParts];
        }
    }

    if ($replyText === null || $replyText === '') {
        $rateLimited = $failure !== null && $failure['rateLimited'];
        $errDetail = $failure !== null
            ? (string)($failure['lastError'] ?? 'unknown')
            : 'empty_reply_from_model (rounds=' . ($round ?? 0) . ', tools=' . implode(',', $toolsUsed) . ')';
        error_log('[MORNING_BRIEF_AI] ' . $errDetail);
        writeErrorLog($pdo ?? null, 'MORNING_BRIEF_AI_502', $errDetail, [
            'provider' => $usedProvider,
            'model' => $usedModel ?? ($ollamaCfg['chat_model'] ?? ''),
            'base_url' => $ollamaCfg['base_url'] ?? '',
            'intent' => $intentProfile['intent'] ?? '',
            'tools_used' => $toolsUsed,
            'prompt' => mb_substr($userQuestion ?? '', 0, 200),
        ]);
        respondJson(
            $rateLimited ? 429 : 502,
            false,
            null,
            $rateLimited
                ? 'ขณะนี้มีการเรียกใช้งาน AI ถี่เกินโควตาทดลองใช้ฟรี (จำกัด 15 ครั้ง/นาที) กรุณารอประมาณ 15-20 วินาทีแล้วลองใหม่อีกครั้ง'
                : 'AI ไม่สามารถประมวลผลคำถามนี้ได้ในขณะนี้ กรุณาลองใหม่หรือปรับคำถามให้เจาะจงขึ้น',
            hasRole(['creator']) ? ['debug_error' => mb_substr($errDetail, 0, 300)] : []
        );
    }

    $responseData = [
        'briefing' => $replyText,
        'provider' => $usedProvider,
        'model' => $usedModel,
        'intent' => $intentProfile['intent'],
        'generated_at' => date('Y-m-d H:i:s'),
        'data_scope' => array_values(array_unique($scopeLog)),
        'tools_used' => array_values(array_unique($toolsUsed)),
        'cached' => false,
    ];
    @file_put_contents($cacheFile, json_encode($responseData, JSON_UNESCAPED_UNICODE), LOCK_EX);

    writeLog(
        $pdo,
        'AI_QUERY',
        'MORNING_BRIEF_AI',
        $selectedDate,
        null,
        ['team' => $team, 'style' => $summaryStyle, 'model' => $usedModel, 'tools' => $responseData['tools_used'], 'scope' => $responseData['data_scope'], 'input_tokens' => $inputTokens, 'output_tokens' => $outputTokens],
        mb_substr($userQuestion, 0, 200)
    );

    respondJson(200, true, $responseData, 'วิเคราะห์ข้อมูลด้วย AI สำเร็จ');
} catch (Throwable $e) {
    writeErrorLog($pdo ?? null, 'MORNING_BRIEF_AI', $e->getMessage(), ['prompt' => $customPrompt ?? '']);
    respondJson(500, false, null, 'เกิดข้อผิดพลาดภายในระบบ AI กรุณาลองใหม่อีกครั้ง');
}
