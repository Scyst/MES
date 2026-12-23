<?php
header('Content-Type: text/html; charset=utf-8');
// page/paintChem/api/export_pdf.php
// Renders printable HTML — browser-native print supporting Single & Batch Multi-Sheet modes.
require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/../../utils/check_auth.php';

$isBlank = !empty($_GET['blank']);
$logDate = $_GET['date'] ?? date('Y-m-d');
$shift   = $_GET['shift'] ?? 'DAY';

// Language mode: th | th_zh | zh | en
$allowedLangs = ['th', 'th_zh', 'zh', 'en'];
$lang = strtolower(trim($_GET['lang'] ?? 'th'));
if (!in_array($lang, $allowedLangs, true)) {
    $lang = 'th';
}

function buildLangUrl(string $targetLang): string {
    $params = $_GET;
    $params['lang'] = $targetLang;
    return '?' . http_build_query($params);
}

$i18nMap = [
    'th' => [
        'html_lang'   => 'th',
        'company'     => 'บริษัท เอส เอ็น ซี ฟอร์เมอร์ จำกัด',
        'title_pre'   => 'Parameter &amp; ',
        'title_em'    => 'Chemicals',
        'title_post'  => ' Control Check Sheet',
        'date_label'  => 'ว/ด/ป: ',
        'shift_label' => 'กะทำงาน: ',
        'shift_day'   => 'กลางวัน (DAY)',
        'shift_night' => 'กลางคืน (NIGHT)',
        'th_no'       => 'ที่',
        'th_proc'     => 'กระบวนการ',
        'th_chem'     => 'สารเคมีที่ใช้',
        'th_param'    => 'หัวข้อควบคุม',
        'th_std'      => 'ค่ามาตรฐาน',
        'th_ctrl'     => 'ค่าควบคุม',
        'th_min'      => 'ต่ำสุด',
        'th_max'      => 'สูงสุด',
        'th_bf'       => 'ก่อนปรับ',
        'th_af'       => 'หลังปรับ',
        'th_kg'       => 'กก.',
        'bake_oven'   => 'Bake Oven Temp. (°C)',
        'dry_oven'    => 'Dry Oven Temp. (°C)',
        'conv_speed'  => 'Speed Conveyor (m/min)',
        'standard'    => 'Standard',
        'note'        => 'Note.',
        'remark'      => 'Remark',
        'prepared'    => 'Prepared by',
        'checked'     => 'Checked by',
        'approved'    => 'Approved by',
        'ovf_yes'     => 'Ovf',
        'ovf_no'      => 'No',
        'print_btn'   => '🖨️ พิมพ์ / บันทึก PDF',
        'print_all'   => '🖨️ พิมพ์ทั้งหมด (Print All %d Pages)',
        'batch_badge' => 'เอกสารทั้งหมด %d ใบ',
        'sheet_tag'   => 'ใบที่ %d / %d — %s (%s)',
        'st_names'    => [],
        'param_labels'=> [],
    ],
    'en' => [
        'html_lang'   => 'en',
        'company'     => 'SNC Former Public Company Limited',
        'title_pre'   => 'Parameter &amp; ',
        'title_em'    => 'Chemicals',
        'title_post'  => ' Control Check Sheet',
        'date_label'  => 'Date: ',
        'shift_label' => 'Shift: ',
        'shift_day'   => 'Day Shift (DAY)',
        'shift_night' => 'Night Shift (NIGHT)',
        'th_no'       => 'No.',
        'th_proc'     => 'Process',
        'th_chem'     => 'Chemicals',
        'th_param'    => 'Control Item',
        'th_std'      => 'Standard',
        'th_ctrl'     => 'Control Limit',
        'th_min'      => 'Min',
        'th_max'      => 'Max',
        'th_bf'       => 'Before',
        'th_af'       => 'After',
        'th_kg'       => 'Kg',
        'bake_oven'   => 'Bake Oven Temp. (°C)',
        'dry_oven'    => 'Dry Oven Temp. (°C)',
        'conv_speed'  => 'Conveyor Speed (m/min)',
        'standard'    => 'Standard',
        'note'        => 'Note / PO',
        'remark'      => 'Remark',
        'prepared'    => 'Prepared by',
        'checked'     => 'Checked by',
        'approved'    => 'Approved by',
        'ovf_yes'     => 'Ovf',
        'ovf_no'      => 'No',
        'print_btn'   => '🖨️ Print / Save PDF',
        'print_all'   => '🖨️ Print All (%d Pages)',
        'batch_badge' => 'Total %d Sheets',
        'sheet_tag'   => 'Sheet %d / %d — %s (%s)',
        'st_names'    => [],
        'param_labels'=> [],
    ],
    'zh' => [
        'html_lang'   => 'zh-CN',
        'company'     => 'SNC Former 股份有限公司',
        'title_pre'   => '工艺参数与',
        'title_em'    => '化学品',
        'title_post'  => '控制检查表',
        'date_label'  => '日期: ',
        'shift_label' => '班次: ',
        'shift_day'   => '白班 (DAY)',
        'shift_night' => '夜班 (NIGHT)',
        'th_no'       => '编号',
        'th_proc'     => '工艺流程',
        'th_chem'     => '使用化学品',
        'th_param'    => '控制项目',
        'th_std'      => '标准值',
        'th_ctrl'     => '控制范围',
        'th_min'      => '下限',
        'th_max'      => '上限',
        'th_bf'       => '调整前',
        'th_af'       => '调整后',
        'th_kg'       => '公斤',
        'bake_oven'   => '固化炉温度 Bake Oven (°C)',
        'dry_oven'    => '水分烘干炉温度 Dry Oven (°C)',
        'conv_speed'  => '链速 Speed Conveyor (m/min)',
        'standard'    => '标准',
        'note'        => '备注 / PO (Note.)',
        'remark'      => '说明 (Remark)',
        'prepared'    => '制作人 (Prepared by)',
        'checked'     => '审核人 (Checked by)',
        'approved'    => '批准人 (Approved by)',
        'ovf_yes'     => '正常(Ovf)',
        'ovf_no'      => '异常(No)',
        'print_btn'   => '🖨️ 打印 / 保存 PDF',
        'print_all'   => '🖨️ 打印全部 (%d 页)',
        'batch_badge' => '共 %d 份表格',
        'sheet_tag'   => '第 %d / %d 页 — %s (%s)',
        'st_names'    => [
            1 => '脱脂 1 (Degreasing 1)<br>6.3 Kg/pt-up',
            2 => '脱脂 2 (Degreasing 2)<br>12.4 Kg/pt-up',
            3 => '水洗 1 (Water Rinse 1)',
            4 => '水洗 2 (Water Rinse 2)',
            5 => '表调 (Surface Cond.)<br>0.2 Kg/day',
            6 => '磷化 (Zinc Phosphate)<br>1.1 Kg/pt-down<br>12.9 Kg/pt-up<br>1 Kg/pt-up',
            7 => '纯水洗 3 (Water Rinse 3)',
            8 => '纯水洗 4 (Water Rinse 4)',
            9 => '去离子水洗<br>(DI Water Rinse)',
        ],
        'param_labels'=> [
            'F_Al'           => 'F.Al (游离碱度)',
            'Temperature'    => '温度 (Temp.)',
            'Pressure'       => '压力 (Pressure)',
            'Conta_WR1'      => 'pH',
            'Conta_WR2'      => 'pH',
            'WaterLevel_WR2' => '水位 (Water level)',
            'pH'             => 'pH',
            'TC'             => 'T.C (总浓度)',
            'FA'             => 'F.A (游离酸)',
            'TA'             => 'T.A (总酸度)',
            'AC'             => 'A.C (促进剂)',
            'Conta_WR3'      => 'pH',
            'Conta_WR4'      => 'pH',
            'WaterLevel_WR4' => '水位 (Water level)',
            'pH_DI'          => 'pH',
            'EC'             => '电导率 (EC)',
            'FlowRate'       => '流量 (Flow rate)',
        ],
    ],
    'th_zh' => [
        'html_lang'   => 'th',
        'company'     => 'บริษัท เอส เอ็น ซี ฟอร์เมอร์ จำกัด / SNC Former 股份有限公司',
        'title_pre'   => 'Parameter &amp; ',
        'title_em'    => 'Chemicals',
        'title_post'  => ' Control Check Sheet (工艺参数与化学品控制表)',
        'date_label'  => 'ว/ด/ป / 日期: ',
        'shift_label' => 'กะทำงาน / 班次: ',
        'shift_day'   => 'กลางวัน / 白班 (DAY)',
        'shift_night' => 'กลางคืน / 夜班 (NIGHT)',
        'th_no'       => 'ที่<br>编号',
        'th_proc'     => 'กระบวนการ<br>工艺流程',
        'th_chem'     => 'สารเคมี<br>化学品',
        'th_param'    => 'หัวข้อควบคุม<br>控制项目',
        'th_std'      => 'ค่ามาตรฐาน<br>标准值',
        'th_ctrl'     => 'ค่าควบคุม / 控制范围',
        'th_min'      => 'ต่ำสุด<br>下限',
        'th_max'      => 'สูงสุด<br>上限',
        'th_bf'       => 'ก่อนปรับ<br>调整前',
        'th_af'       => 'หลังปรับ<br>调整后',
        'th_kg'       => 'กก.<br>kg',
        'bake_oven'   => 'Bake Oven Temp. / 固化炉温度 (°C)',
        'dry_oven'    => 'Dry Oven Temp. / 水分烘干炉温度 (°C)',
        'conv_speed'  => 'Speed Conveyor / 链速 (m/min)',
        'standard'    => 'Standard / 标准',
        'note'        => 'Note. / 备注',
        'remark'      => 'Remark / 说明',
        'prepared'    => 'Prepared / 制作人',
        'checked'     => 'Checked / 审核人',
        'approved'    => 'Approved / 批准人',
        'ovf_yes'     => 'Ovf/正常',
        'ovf_no'      => 'No/异常',
        'print_btn'   => '🖨️ พิมพ์ / 打印 PDF',
        'print_all'   => '🖨️ พิมพ์ทั้งหมด / 打印全部 (%d)',
        'batch_badge' => 'เอกสารทั้งหมด / 共 %d 份',
        'sheet_tag'   => 'ใบที่ / 第 %d / %d — %s (%s)',
        'st_names'    => [
            1 => 'Degreasing 1 脱脂1<br>6.3 Kg/pt-up',
            2 => 'Degreasing 2 脱脂2<br>12.4 Kg/pt-up',
            3 => 'Water Rinse 1 水洗1',
            4 => 'Water Rinse 2 水洗2',
            5 => 'Surface Cond. 表调<br>0.2 Kg/day',
            6 => 'Zinc Phosphate 磷化<br>1.1 Kg/pt-down<br>12.9 Kg/pt-up<br>1 Kg/pt-up',
            7 => 'Water Rinse 3 纯水洗3',
            8 => 'Water Rinse 4 纯水洗4',
            9 => 'DI Water Rinse<br>去离子水洗',
        ],
        'param_labels'=> [
            'F_Al'           => 'F.Al 游离碱',
            'Temperature'    => 'Temp. 温度',
            'Pressure'       => 'Press. 压力',
            'Conta_WR1'      => 'pH',
            'Conta_WR2'      => 'pH',
            'WaterLevel_WR2' => 'Level 水位',
            'pH'             => 'pH',
            'TC'             => 'T.C 总浓度',
            'FA'             => 'F.A 游离酸',
            'TA'             => 'T.A 总酸度',
            'AC'             => 'A.C 促进剂',
            'Conta_WR3'      => 'pH',
            'Conta_WR4'      => 'pH',
            'WaterLevel_WR4' => 'Level 水位',
            'pH_DI'          => 'pH',
            'EC'             => 'EC 电导率',
            'FlowRate'       => 'Flow 流量',
        ],
    ],
];
$t = $i18nMap[$lang];

// Batch parameters
$isBatch = !empty($_GET['batch']) || !empty($_GET['header_ids']) || !empty($_GET['start_date']);
$headerIdsParam = trim($_GET['header_ids'] ?? '');
$startDate = trim($_GET['start_date'] ?? '');
$endDate   = trim($_GET['end_date'] ?? '');
$batchShift = strtoupper(trim($_GET['shift'] ?? ''));

$headersList = [];

if ($isBatch) {
    if ($headerIdsParam !== '') {
        $idArr = array_filter(array_map('intval', explode(',', $headerIdsParam)));
        if (!empty($idArr)) {
            $inPlaceholders = implode(',', array_fill(0, count($idArr), '?'));
            $stmt = $pdo->prepare("SELECT h.*, 
                       up.fullname AS prepared_by_name,
                       uc.fullname AS checked_by_name,
                       ua.fullname AS approved_by_name
                FROM dbo.PAINT_CHEM_SHEET_HEADER h
                LEFT JOIN dbo.USERS up ON up.id = h.prepared_by
                LEFT JOIN dbo.USERS uc ON uc.id = h.checked_by
                LEFT JOIN dbo.USERS ua ON ua.id = h.approved_by
                WHERE h.header_id IN ($inPlaceholders)
                ORDER BY h.log_date ASC, h.shift ASC");
            $stmt->execute(array_values($idArr));
            $headersList = $stmt->fetchAll();
        }
    } elseif ($startDate !== '' && $endDate !== '') {
        $shiftSql = in_array($batchShift, ['DAY', 'NIGHT']) ? "AND h.shift = ?" : "";
        $params = [$startDate, $endDate];
        if (in_array($batchShift, ['DAY', 'NIGHT'])) $params[] = $batchShift;

        $stmt = $pdo->prepare("SELECT h.*, 
                   up.fullname AS prepared_by_name,
                   uc.fullname AS checked_by_name,
                   ua.fullname AS approved_by_name
            FROM dbo.PAINT_CHEM_SHEET_HEADER h
            LEFT JOIN dbo.USERS up ON up.id = h.prepared_by
            LEFT JOIN dbo.USERS uc ON uc.id = h.checked_by
            LEFT JOIN dbo.USERS ua ON ua.id = h.approved_by
            WHERE h.log_date BETWEEN ? AND ? $shiftSql
            ORDER BY h.log_date ASC, h.shift ASC");
        $stmt->execute($params);
        $headersList = $stmt->fetchAll();
    }
} else {
    // Single sheet mode (existing behavior)
    $stmtH = $pdo->prepare("SELECT h.*, 
               up.fullname AS prepared_by_name,
               uc.fullname AS checked_by_name,
               ua.fullname AS approved_by_name
        FROM dbo.PAINT_CHEM_SHEET_HEADER h
        LEFT JOIN dbo.USERS up ON up.id = h.prepared_by
        LEFT JOIN dbo.USERS uc ON uc.id = h.checked_by
        LEFT JOIN dbo.USERS ua ON ua.id = h.approved_by
        WHERE h.log_date = ? AND h.shift = ?");
    if (!$isBlank) {
        $stmtH->execute([$logDate, $shift]);
        $singleH = $stmtH->fetch();
        if ($singleH) {
            $headersList = [$singleH];
        } else {
            $headersList = [];
        }
    } else {
        $headersList = [null]; // Blank sheet template
    }
}

$stations = [
    1 => ['name' => 'Degreasing 1<br>6.3 Kg/pt-up',    'chem' => 'FC-TS008', 'params' => [
        ['key' => 'F_Al',        'label' => 'F.Al',        'std' => '10-14 pt',    'min' => '10',  'max' => '14',  'hasKg' => true,  'isOvf' => false],
        ['key' => 'Temperature', 'label' => 'Temperature', 'std' => '25-35 °C',    'min' => '25',  'max' => '35',  'hasKg' => true, 'isOvf' => false],
        ['key' => 'Pressure',    'label' => 'Pressure',    'std' => '0.4-0.8 Bar', 'min' => '0.4', 'max' => '0.8', 'hasKg' => true, 'isOvf' => false],
    ]],
    2 => ['name' => 'Degreasing 2<br>12.4 Kg/pt-up',   'chem' => 'FC-TS008', 'params' => [
        ['key' => 'F_Al',        'label' => 'F.Al',        'std' => '10-14 pt',    'min' => '10',  'max' => '14',  'hasKg' => true,  'isOvf' => false],
        ['key' => 'Temperature', 'label' => 'Temperature', 'std' => '25-35 °C',    'min' => '25',  'max' => '35',  'hasKg' => true, 'isOvf' => false],
        ['key' => 'Pressure',    'label' => 'Pressure',    'std' => '0.4-0.8 Bar', 'min' => '0.4', 'max' => '0.8', 'hasKg' => true, 'isOvf' => false],
    ]],
    3 => ['name' => 'Water Rinse 1', 'chem' => 'Water Rinse 1', 'params' => [
        ['key' => 'Conta_WR1',      'label' => 'pH',         'std' => '-',            'min' => '-',   'max' => '-',   'hasKg' => true, 'isOvf' => false],
        ['key' => 'Pressure',       'label' => 'Pressure',   'std' => '0.4-0.8 Bar', 'min' => '0.4', 'max' => '0.8', 'hasKg' => true, 'isOvf' => false],
    ]],
    4 => ['name' => 'Water Rinse 2', 'chem' => 'Water Rinse 2', 'params' => [
        ['key' => 'Conta_WR2',      'label' => 'pH',         'std' => '-',            'min' => '-',   'max' => '-',   'hasKg' => true, 'isOvf' => false],
        ['key' => 'Pressure',       'label' => 'Pressure',   'std' => '0.4-0.8 Bar', 'min' => '0.4', 'max' => '0.8', 'hasKg' => true, 'isOvf' => false],
        ['key' => 'WaterLevel_WR2', 'label' => 'Water level','std' => '> Overflow',  'min' => '-',   'max' => '-',   'hasKg' => false, 'isOvf' => true],
    ]],
    5 => ['name' => 'Surface Cond.<br>0.2 Kg/day', 'chem' => 'NT-4055<br>PL-XG<br>AD-4977', 'params' => [
        ['key' => 'pH',             'label' => 'pH',         'std' => '9.0-11.0',    'min' => '9.0', 'max' => '11.0','hasKg' => true, 'isOvf' => false],
        ['key' => 'TC',             'label' => 'T.C',        'std' => '2.0-4.0 pt',  'min' => '2.0', 'max' => '4.0', 'hasKg' => true, 'isOvf' => false],
        ['key' => 'Pressure',       'label' => 'Pressure',   'std' => '0.4-0.8 Bar', 'min' => '0.4', 'max' => '0.8', 'hasKg' => true, 'isOvf' => false],
    ]],
    6 => ['name' => 'Zinc Phosphate<br>1.1 Kg/pt-down<br>12.9 Kg/pt-up<br>1 Kg/pt-up', 'chem' => 'NT-4055<br>PB-LT5103 RF-1<br>AC-131<br>AJ-T6', 'params' => [
        ['key' => 'Temperature',    'label' => 'Temperature',        'std' => '25-35 °C',    'min' => '25',  'max' => '35',  'hasKg' => true, 'isOvf' => false],
        ['key' => 'FA',             'label' => 'F.A.(Free Acid)',    'std' => '0.3-0.5 pt',  'min' => '0.3', 'max' => '0.5', 'hasKg' => true,  'isOvf' => false],
        ['key' => 'TA',             'label' => 'T.A.(Total Acidity)','std' => '23-27 pt',    'min' => '23',  'max' => '27',  'hasKg' => true,  'isOvf' => false],
        ['key' => 'AC',             'label' => 'A.C',                'std' => '2.0-4.0 pt',  'min' => '2.0', 'max' => '4.0', 'hasKg' => true,  'isOvf' => false],
        ['key' => 'Pressure',       'label' => 'Pressure',           'std' => '0.4-0.8 Bar', 'min' => '0.4', 'max' => '0.8', 'hasKg' => true, 'isOvf' => false],
    ]],
    7 => ['name' => 'Water Rinse 3', 'chem' => 'DI Water Rinse', 'params' => [
        ['key' => 'Conta_WR3',      'label' => 'pH',         'std' => '-',            'min' => '-',   'max' => '-',   'hasKg' => true, 'isOvf' => false],
        ['key' => 'Pressure',       'label' => 'Pressure',   'std' => '0.4-0.8 Bar', 'min' => '0.4', 'max' => '0.8', 'hasKg' => true, 'isOvf' => false],
    ]],
    8 => ['name' => 'Water Rinse 4', 'chem' => 'DI Water Rinse', 'params' => [
        ['key' => 'Conta_WR4',      'label' => 'pH',         'std' => '-',            'min' => '-',   'max' => '-',   'hasKg' => true, 'isOvf' => false],
        ['key' => 'Pressure',       'label' => 'Pressure',   'std' => '0.4-0.8 Bar', 'min' => '0.4', 'max' => '0.8', 'hasKg' => true, 'isOvf' => false],
        ['key' => 'WaterLevel_WR4', 'label' => 'Water level','std' => '> Overflow',  'min' => '-',   'max' => '-',   'hasKg' => false, 'isOvf' => true],
    ]],
    9 => ['name' => 'Deionized<br>Water Rinse', 'chem' => 'DI Water Rinse', 'params' => [
        ['key' => 'pH_DI',          'label' => 'pH',         'std' => '-',           'min' => '-',   'max' => '-',   'hasKg' => true, 'isOvf' => false],
        ['key' => 'EC',             'label' => 'EC',         'std' => '< 300 µS/cm',  'min' => '-',   'max' => '300', 'hasKg' => true, 'isOvf' => false],
        ['key' => 'FlowRate',       'label' => 'Flow rate',  'std' => '> 1.5 m3/hr', 'min' => '1.5', 'max' => '-',   'hasKg' => true, 'isOvf' => false],
    ]],
];

$totalSheets = count($headersList);
$docTitle = $totalSheets > 1 
    ? "Paint Chem Check Sheets — ชุดเอกสาร " . $totalSheets . " ใบ" 
    : "Paint Chem Check Sheet — " . htmlspecialchars($logDate) . " " . htmlspecialchars($shift);
?>
<!DOCTYPE html>
<html lang="<?php echo $t['html_lang']; ?>">
<head>
<meta charset="UTF-8">
<title><?php echo $docTitle; ?></title>
<style>
  @media screen { html { zoom: 110%; } }
  @media print {
    html { zoom: 100%; }
    .no-print { display: none !important; }
  }

  /* ===== PAGE SETUP ===== */
  @page {
    size: A4 landscape;
    margin: 5mm 5mm 5mm 5mm;
  }

  * { box-sizing: border-box; margin: 0; padding: 0; }

  body {
    font-family: 'TH Sarabun New', 'Sarabun', 'Microsoft YaHei', 'PingFang SC', 'Noto Sans SC', 'Arial', sans-serif;
    font-size: 7.5pt;
    color: #000;
    background: #525659;   /* dark background = paper preview */
    padding: 58px 0 18px 0;
  }

  /* ===== PAPER CARD ===== */
  .page {
    width: 287mm;         /* A4L = 297mm minus 5mm*2 = 287mm */
    height: 198mm;
    background: #fff;
    margin: 0 auto 18px auto;
    padding: 3mm 4mm;
    box-shadow: 0 4px 16px rgba(0,0,0,0.55);
    position: relative;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    page-break-inside: avoid;
    break-inside: avoid;
    page-break-after: always;
    break-after: page;
  }
  .page:last-child {
    margin-bottom: 0;
  }

  /* ===== TOP ACTION BAR ===== */
  .no-print-bar {
    position: fixed;
    top: 12px;
    right: 18px;
    z-index: 9999;
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .lang-switcher {
    display: inline-flex;
    background: rgba(15, 23, 42, 0.92);
    border-radius: 6px;
    padding: 3px;
    gap: 2px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    font-family: 'Microsoft YaHei', 'Sarabun', sans-serif;
  }
  .lang-switcher a {
    color: #cbd5e1;
    text-decoration: none;
    font-size: 12px;
    font-weight: 600;
    padding: 5px 10px;
    border-radius: 4px;
    transition: background 0.15s, color 0.15s;
    white-space: nowrap;
  }
  .lang-switcher a:hover {
    color: #fff;
    background: rgba(255,255,255,0.12);
  }
  .lang-switcher a.active {
    background: #2563eb;
    color: #fff;
  }
  .no-print-bar button {
    background: #2563eb;
    color: #fff;
    border: none;
    padding: 8px 18px;
    border-radius: 6px;
    font-size: 13px;
    font-weight: bold;
    cursor: pointer;
    box-shadow: 0 4px 12px rgba(0,0,0,0.35);
    transition: background 0.15s;
  }
  .no-print-bar button:hover {
    background: #1d4ed8;
  }
  .no-print-badge {
    background: rgba(15, 23, 42, 0.9);
    color: #fff;
    padding: 7px 14px;
    border-radius: 6px;
    font-size: 12px;
    font-family: sans-serif;
    font-weight: 600;
    box-shadow: 0 4px 12px rgba(0,0,0,0.25);
  }

  /* ===== DOCUMENT HEADER ===== */
  table.doc-header {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 2mm;
    flex-shrink: 0;
  }
  table.doc-header td {
    vertical-align: middle;
    border: none;
    padding: 0;
  }
  .doc-title {
    font-size: <?php echo ($lang === 'th_zh' || $lang === 'zh') ? '11.5pt' : '14pt'; ?>;
    font-weight: bold;
    color: #1e3a5f;
    letter-spacing: 0.3px;
    text-align: center;
  }
  .doc-title span { color: #dc2626; }
  .doc-meta {
    text-align: right;
    font-size: 7.5pt;
    line-height: 1.4;
  }
  .doc-meta .meta-label { color: #555; }
  .doc-meta .meta-value { font-weight: bold; }

  /* ===== MAIN TABLE ===== */
  table.main {
    width: 100%;
    border-collapse: collapse;
    font-size: 6.2pt;
    table-layout: fixed;
    flex-shrink: 0;
  }
  table.main th,
  table.main td {
    border: 1px solid #374151;
    padding: 3px 1.5px;
    text-align: center;
    vertical-align: middle;
    word-break: break-word;
    overflow: hidden;
    line-height: 1.25;
  }
  .bg-header {
    background-color: #1e3a5f;
    color: #fff;
    font-weight: bold;
    font-size: 6.2pt;
  }
  .bg-sub {
    background-color: #dbeafe;
    color: #1e3a5f;
    font-weight: bold;
    font-size: 5.8pt;
  }
  .oor { background-color: #fee2e2; color: #b91c1c; font-weight: bold; }
  .align-left { text-align: left; }

  /* ===== COLUMN WIDTHS ===== */
  col.c-no    { width: 7mm;  }
  col.c-proc  { width: 18mm; }
  col.c-chem  { width: 16mm; }
  col.c-param { width: 17mm; }
  col.c-std   { width: 13mm; }
  col.c-min   { width: 7.2mm;  }
  col.c-max   { width: 7.2mm;  }
  col.c-bf    { width: 10.65mm; }
  col.c-af    { width: 10.65mm; }
  col.c-kg    { width: 10.65mm; }

  /* ===== DYNAMIC FOOTER SECTION ===== */
  .footer-container {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-height: 0;
    margin-top: 2.5mm;
  }
  table.footer-tbl {
    width: 100%;
    height: 100%;
    flex: 1;
    border-collapse: collapse;
    font-size: 6.5pt;
  }
  table.footer-tbl td, table.footer-tbl th {
    border: 1px solid #374151;
    padding: 3px 5px;
    vertical-align: middle;
  }
  table.footer-tbl th {
    height: 18px;
    padding: 2px 4px;
    font-weight: bold;
    text-align: center;
  }
  .sig-row td {
    vertical-align: bottom !important;
    text-align: center !important;
    padding-bottom: 8px !important;
  }
  .note-cell {
    vertical-align: top !important;
    text-align: left !important;
  }
  .remark-cell {
    vertical-align: top !important;
    text-align: center !important;
  }
  .bg-std { background-color: #dbeafe; font-weight: bold; text-align: center; }
  .bg-remark { background-color: #f0f9ff; font-weight: bold; text-align: center; }

  /* ===== PRINT OVERRIDES ===== */
  @media print {
    html, body {
      width: 100% !important;
      height: auto !important;
      background: white !important;
      padding: 0 !important;
      margin: 0 !important;
      overflow: visible !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .no-print, .no-print-bar { display: none !important; }
    .page {
      width: 100% !important;
      max-width: 100% !important;
      height: 198mm !important;
      max-height: 198mm !important;
      margin: 0 !important;
      padding: 2mm 3mm !important;
      box-shadow: none !important;
      display: flex !important;
      flex-direction: column !important;
      overflow: hidden !important;
      page-break-after: always !important;
      break-after: page !important;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    .page:last-child {
      page-break-after: auto !important;
      break-after: auto !important;
    }
    .doc-header {
      flex-shrink: 0 !important;
      margin-bottom: 2mm !important;
    }
    table.main {
      flex-shrink: 0 !important;
      font-size: 6pt !important;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    table.main th,
    table.main td {
      padding: 3px 1.5px !important;
      line-height: 1.25 !important;
    }
    .footer-container {
      flex: 1 !important;
      display: flex !important;
      flex-direction: column !important;
      min-height: 0 !important;
      margin-top: 2mm !important;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    table.footer-tbl {
      width: 100% !important;
      height: 100% !important;
      flex: 1 !important;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
  }
</style>
</head>
<body>

<?php if ($totalSheets > 0): ?>
<div class="no-print-bar">
  <div class="lang-switcher" role="group" aria-label="Language">
    <a href="<?php echo htmlspecialchars(buildLangUrl('th')); ?>" class="<?php echo $lang === 'th' ? 'active' : ''; ?>">ไทย</a>
    <a href="<?php echo htmlspecialchars(buildLangUrl('th_zh')); ?>" class="<?php echo $lang === 'th_zh' ? 'active' : ''; ?>">ไทย / 中文</a>
    <a href="<?php echo htmlspecialchars(buildLangUrl('zh')); ?>" class="<?php echo $lang === 'zh' ? 'active' : ''; ?>">中文</a>
    <a href="<?php echo htmlspecialchars(buildLangUrl('en')); ?>" class="<?php echo $lang === 'en' ? 'active' : ''; ?>">English</a>
  </div>
  <?php if ($totalSheets > 1): ?>
  <span class="no-print-badge"><?php echo sprintf($t['batch_badge'], $totalSheets); ?></span>
  <button onclick="window.print()"><?php echo sprintf($t['print_all'], $totalSheets); ?></button>
  <?php else: ?>
  <button onclick="window.print()"><?php echo $t['print_btn']; ?></button>
  <?php endif; ?>
</div>
<?php endif; ?>

<?php
if ($totalSheets === 0) {
    echo '<div style="max-width:500px; margin:80px auto; background:#fff; padding:32px; border-radius:12px; text-align:center; font-family:sans-serif; box-shadow:0 4px 16px rgba(0,0,0,0.2);">';
    echo '<h3 style="color:#1e3a5f; margin-bottom:8px; font-size:18px;">ไม่พบข้อมูลเอกสารตามเงื่อนไขที่เลือก</h3>';
    echo '<p style="color:#666; font-size:14px; margin-bottom:20px;">กรุณาตรวจสอบช่วงวันที่หรือเงื่อนไขการค้นหาอีกครั้ง</p>';
    echo '<button onclick="window.close()" style="background:#e2e8f0; color:#334155; border:none; padding:8px 20px; border-radius:6px; font-weight:bold; cursor:pointer;">ปิดหน้าต่างนี้</button>';
    echo '</div>';
}

function renderSheetPage($header, $logs, $shift, $logDate, $isBlank, $stations, $sheetIndex, $totalSheets, $t, $lang) {
    $timeSlots = $shift === 'DAY'
        ? ['08:00-09:00','10:00-11:00','13:00-14:00','15:00-16:00','17:30-18:30','19:30-20:30']
        : ['20:00-22:00','22:00-00:00','01:00-03:00','03:00-05:00','05:30-07:00','07:00-08:00'];

    $noteLines = [];
    $legacyNote = trim((string)($header['note'] ?? ''));
    if ($legacyNote !== '') $noteLines[] = $legacyNote;
    foreach ($timeSlots as $ts) {
        $slotNote = trim((string)($logs[12]['SlotNote'][$ts]['note'] ?? ''));
        if ($slotNote !== '') $noteLines[] = '[' . $ts . '] ' . $slotNote;
    }
    $noteText = implode("\n", $noteLines);
    $noteCount = count($noteLines);
    $noteLen = mb_strlen($noteText);
    $isMultiCol = ($noteCount >= 5 || $noteLen > 220);
    $noteFontSize = ($noteCount >= 7 || $noteLen > 300) ? '5.2pt' : (($noteCount >= 5 || $noteLen > 180) ? '5.8pt' : '6.5pt');
    $noteColStyle = $isMultiCol ? "column-count: 2; column-gap: 5mm; -webkit-column-count: 2; -webkit-column-gap: 5mm;" : "";
    $preparedBy = $header['prepared_by_name'] ?? '';
    $checkedBy  = $header['checked_by_name'] ?? '';
    $approvedBy = $header['approved_by_name'] ?? '';
    $shiftLabel = $shift === 'DAY' ? $t['shift_day'] : $t['shift_night'];
    $dateLabel  = $isBlank ? '.....................' : date('d/m/Y', strtotime($logDate));
    $cellFont   = ($lang === 'th_zh') ? '5.3pt' : '5.8pt';
?>
<div class="page">
  <?php if ($totalSheets > 1): ?>
  <div class="no-print" style="position:absolute; top:2px; left:6px; font-size:10px; color:#6b7280; font-family:sans-serif;">
    <?php echo sprintf($t['sheet_tag'], $sheetIndex, $totalSheets, htmlspecialchars($logDate), $shift); ?>
  </div>
  <?php endif; ?>

  <!-- ===== DOCUMENT HEADER ===== -->
  <table class="doc-header">
    <tr>
      <td width="25%">
          <img alt="SNC Logo" src="/iot-toolbox/sandbox-b9/Toolbox/assets/logo.webp" style="height: 28px; object-fit: contain; margin-bottom: 2px;">
          <div style="font-size:6.2pt;color:#555;margin-top:1px;"><?php echo $t['company']; ?></div>
        </td>
      <td width="50%">
        <div class="doc-title">
          <?php echo $t['title_pre']; ?><span><?php echo $t['title_em']; ?></span><?php echo $t['title_post']; ?>
        </div>
      </td>
      <td width="24%" class="doc-meta">
        <div><span class="meta-label"><?php echo $t['date_label']; ?></span><span class="meta-value"><?php echo $dateLabel; ?></span></div>
        <div><span class="meta-label"><?php echo $t['shift_label']; ?></span><span class="meta-value"><?php echo $shiftLabel; ?></span></div>
      </td>
    </tr>
  </table>

  <!-- ===== MAIN DATA TABLE ===== -->
  <table class="main">
    <colgroup>
      <col class="c-no">
      <col class="c-proc">
      <col class="c-chem">
      <col class="c-param">
      <col class="c-std">
      <col class="c-min">
      <col class="c-max">
      <?php for ($i = 0; $i < 6; $i++): ?>
      <col class="c-bf"><col class="c-af"><col class="c-kg">
      <?php endfor; ?>
    </colgroup>
    <thead>
      <tr class="bg-header">
        <th rowspan="2"><?php echo $t['th_no']; ?></th>
        <th rowspan="2"><?php echo $t['th_proc']; ?></th>
        <th rowspan="2"><?php echo $t['th_chem']; ?></th>
        <th rowspan="2"><?php echo $t['th_param']; ?></th>
        <th rowspan="2"><?php echo $t['th_std']; ?></th>
        <th colspan="2"><?php echo $t['th_ctrl']; ?></th>
        <?php foreach ($timeSlots as $ts): ?>
        <th colspan="3"><?php echo htmlspecialchars($ts); ?></th>
        <?php endforeach; ?>
      </tr>
      <tr class="bg-sub">
        <th><?php echo $t['th_min']; ?></th>
        <th><?php echo $t['th_max']; ?></th>
        <?php for ($i = 0; $i < 6; $i++): ?>
        <th><?php echo $t['th_bf']; ?></th><th><?php echo $t['th_af']; ?></th><th><?php echo $t['th_kg']; ?></th>
        <?php endfor; ?>
      </tr>
    </thead>
    <tbody>
    <?php foreach ($stations as $sNo => $st):
        $rowspan = count($st['params']);
        $stName = $t['st_names'][$sNo] ?? $st['name']; ?>
      <?php foreach ($st['params'] as $idx => $p):
          $isFirst = ($idx === 0);
          $pLabel = $t['param_labels'][$p['key']] ?? $p['label']; ?>
      <tr>
        <?php if ($isFirst): ?>
        <td rowspan="<?php echo $rowspan; ?>" style="font-weight:bold;"><?php echo $sNo; ?></td>
        <td rowspan="<?php echo $rowspan; ?>" style="text-align:left;font-size:<?php echo $cellFont; ?>;"><?php echo $stName; ?></td>
        <td rowspan="<?php echo $rowspan; ?>" style="text-align:left;font-size:5.6pt;"><?php echo $st['chem']; ?></td>
        <?php endif; ?>
        <td class="align-left" style="font-size:<?php echo $cellFont; ?>;"><?php echo htmlspecialchars($pLabel); ?></td>
        <td style="font-size:5.6pt;"><?php echo $p['std']; ?></td>
        <td><?php echo $p['min']; ?></td>
        <td><?php echo $p['max']; ?></td>
        <?php foreach ($timeSlots as $ts):
            $log = $logs[$sNo][$p['key']][$ts] ?? null;
            if ($p['isOvf']) {
                $bf = $log ? ($log['is_overflow'] ? $t['ovf_yes'] : $t['ovf_no']) : '';
                $af = ''; $kg = '';
            } else {
                $bf = $log && $log['before_value'] !== null ? $log['before_value'] : '';
                $af = $log && $log['after_value']  !== null ? $log['after_value']  : '';
                $kg = ($p['hasKg'] && $log && $log['chemical_added_kg'] !== null) ? $log['chemical_added_kg'] : '';
            }
        ?>
        <td><?php echo htmlspecialchars((string)$bf); ?></td>
        <td><?php echo htmlspecialchars((string)$af); ?></td>
        <td><?php echo htmlspecialchars((string)$kg); ?></td>
        <?php endforeach; ?>
      </tr>
      <?php endforeach; ?>
    <?php endforeach; ?>
        <tr>
          <td colspan="3" style="text-align:right;font-weight:bold;background:#f8fafc;"><?php echo $t['bake_oven']; ?></td>
          <td style="font-weight:bold;background:#f8fafc;"><?php echo $t['standard']; ?></td>
          <td class="bg-std">175 – 220</td>
          <td colspan="2" style="background-color: #4b5563;"></td>
          <?php foreach ($timeSlots as $ts):
              $lb = $logs[10]['BakeOvenTemp'][$ts] ?? null;
              $valb = $lb ? htmlspecialchars((string)$lb['before_value']) : '';
          ?>
          <td colspan="3"><?php echo $valb; ?></td>
          <?php endforeach; ?>
        </tr>
      <tr>
          <td colspan="3" style="text-align:right;font-weight:bold;background:#f8fafc;"><?php echo $t['dry_oven']; ?></td>
          <td style="font-weight:bold;background:#f8fafc;"><?php echo $t['standard']; ?></td>
          <td class="bg-std">175 – 220</td>
          <td colspan="2" style="background-color: #4b5563;"></td>
          <?php foreach ($timeSlots as $ts):
              $ld = $logs[10]['DryOvenTemp'][$ts] ?? null;
              $vald = $ld ? htmlspecialchars((string)$ld['before_value']) : '';
          ?>
          <td colspan="3"><?php echo $vald; ?></td>
          <?php endforeach; ?>
        </tr>
        <tr>
          <td colspan="3" style="text-align:right;font-weight:bold;background:#f8fafc;"><?php echo $t['conv_speed']; ?></td>
          <td style="font-weight:bold;background:#f8fafc;"><?php echo $t['standard']; ?></td>
          <td class="bg-std">2.5 – 5.0</td>
          <td colspan="2" style="background-color: #4b5563;"></td>
          <?php foreach ($timeSlots as $ts):
              $lc = $logs[11]['ConveyorSpeed'][$ts] ?? null;
              $valc = $lc ? htmlspecialchars((string)$lc['before_value']) : '';
          ?>
          <td colspan="3"><?php echo $valc; ?></td>
          <?php endforeach; ?>
        </tr>
    </tbody>
  </table>

  <!-- ===== DYNAMIC FOOTER / SIGNATURE SECTION ===== -->
  <div class="footer-container">
    <table class="footer-tbl">
      <thead>
        <tr>
          <th width="42%" style="text-align:left; font-size:7pt; color:#1e3a5f;"><?php echo $t['note']; ?></th>
          <th width="16%" class="bg-remark" style="font-size:7pt; color:#1e3a5f;"><?php echo $t['remark']; ?></th>
          <th width="14%"><?php echo $t['prepared']; ?></th>
          <th width="14%"><?php echo $t['checked']; ?></th>
          <th width="14%"><?php echo $t['approved']; ?></th>
        </tr>
      </thead>
      <tbody>
        <tr class="sig-row">
          <td class="note-cell">
            <div style="font-size:<?php echo $noteFontSize; ?>; line-height:1.2; <?php echo $noteColStyle; ?>">
              <?php if (empty($noteLines)): ?>
                &nbsp;
              <?php else: ?>
                <?php foreach ($noteLines as $nl): ?>
                  <div style="break-inside: avoid; -webkit-column-break-inside: avoid; margin-bottom: 2px;"><?php echo htmlspecialchars($nl); ?></div>
                <?php endforeach; ?>
              <?php endif; ?>
            </div>
          </td>
          <td class="remark-cell bg-remark"></td>
          <td>
            <div style="margin-bottom:6px; color:#555;">...................................</div>
            <div style="font-size:6.5pt; font-weight:bold;"><?php echo htmlspecialchars($preparedBy); ?></div>
          </td>
          <td>
            <div style="margin-bottom:6px; color:#555;">...................................</div>
            <div style="font-size:6.5pt; font-weight:bold;"><?php echo htmlspecialchars($checkedBy); ?></div>
          </td>
          <td>
            <div style="margin-bottom:6px; color:#555;">...................................</div>
            <div style="font-size:6.5pt; font-weight:bold;"><?php echo htmlspecialchars($approvedBy); ?></div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</div><!-- .page -->
<?php
}

$sheetIndex = 1;
foreach ($headersList as $h) {
    $curShift = $h ? $h['shift'] : ($shift ?: 'DAY');
    $curDate  = $h ? $h['log_date'] : $logDate;
    $curLogs  = [];
    if ($h) {
        $stmtL = $pdo->prepare("SELECT time_slot, station_no, parameter_key, before_value, after_value, chemical_added_kg, is_overflow, note FROM dbo.PAINT_CHEM_LOG WHERE header_id = ?");
        $stmtL->execute([$h['header_id']]);
        while ($row = $stmtL->fetch()) {
            $curLogs[$row['station_no']][$row['parameter_key']][$row['time_slot']] = $row;
        }
    }
    renderSheetPage($h, $curLogs, $curShift, $curDate, $isBlank, $stations, $sheetIndex++, $totalSheets, $t, $lang);
}
?>

</body>
</html>
