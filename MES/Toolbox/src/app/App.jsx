import React, { Suspense, lazy } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import AppLayout from '../shared/components/AppLayout';
import ErrorBoundary from '../shared/components/ErrorBoundary';
import GlobalAiAssistant from '../shared/components/GlobalAiAssistant';
import { AuthProvider, useAuth } from '../shared/contexts/AuthContext';
import { FeedbackProvider } from '../shared/contexts/FeedbackContext';
import { LanguageProvider } from '../shared/contexts/LanguageContext';

// 🚀 Lazy Loading โมดูลต่างๆ
const HomeDashboard = lazy(() => import('../modules/Home/pages/HomeDashboard'));
const UserManagement = lazy(() => import('../modules/Admin/pages/UserManagement'));
const SystemSettingsPage = lazy(() => import('../modules/SystemSettings/pages/SystemSettingsPage'));
const SystemBlueprintPage = lazy(() => import('../modules/SystemBlueprint/pages/SystemBlueprintPage'));
const ProfilePage = lazy(() => import('../modules/Profile/pages/ProfilePage'));
const Login = lazy(() => import('../modules/Auth/pages/Login'));
const PaintChemEntryPage = lazy(() => import('../modules/PaintChem/pages/PaintChemEntryPage'));
const TransportApp = lazy(() => import('../modules/Transport/TransportApp'));
const TeamPlannerApp = lazy(() => import('../modules/TeamPlanner/TeamPlannerApp'));
const InboundHubPage = lazy(() => import('../modules/InboundHub/pages/InboundHubPage'));
const StandalonePartnerPortalPage = lazy(() => import('../modules/InboundHub/pages/StandalonePartnerPortalPage'));
const DocumentCenterPage = lazy(() => import('../modules/DocumentCenter/pages/DocumentCenterPage'));
const LearningHubApp = lazy(() => import('../modules/LearningHub/LearningHubApp'));
const StoreApp = lazy(() => import('../modules/Store/StoreApp'));
const UtilityDashboardPage = lazy(() => import('../modules/Utility/pages/UtilityDashboardPage'));
const ForkliftPage = lazy(() => import('../modules/Forklift/pages/ForkliftPage'));
const DailyLogPage = lazy(() => import('../modules/DailyLog/pages/DailyLogPage'));
const FleetLogPage = lazy(() => import('../modules/FleetLog/pages/FleetLogPage'));
const ProductionPage = lazy(() => import('../modules/Production/pages/ProductionPage'));
const ScanBarcodePage = lazy(() => import('../modules/Production/pages/ScanBarcodePage'));
const PeEnterprisePage = lazy(() => import('../modules/PE/pages/PeEnterprisePage'));
const PeRequestPage = lazy(() => import('../modules/PE/pages/PeRequestPage'));
const PeTechMobilePage = lazy(() => import('../modules/PE/pages/PeTechMobilePage'));
const QmsPage = lazy(() => import('../modules/QMS/pages/QmsPage'));
const IqsInspectionPage = lazy(() => import('../modules/IQS/pages/IqsInspectionPage'));
const ManpowerPage = lazy(() => import('../modules/Manpower/pages/ManpowerPage'));
const Audit5sPage = lazy(() => import('../modules/Manpower/pages/Audit5sPage'));
const DailyPlanningPage = lazy(() => import('../modules/Planning/pages/DailyPlanningPage'));
const SalesPage = lazy(() => import('../modules/Sales/pages/SalesPage'));
const LoadingReportPage = lazy(() => import('../modules/LoadingReport/pages/LoadingReportPage'));
const AutoInvoicePage = lazy(() => import('../modules/AutoInvoice/pages/AutoInvoicePage'));
const ManagementPage = lazy(() => import('../modules/Management/pages/ManagementPage'));
const OeeDashboardPage = lazy(() => import('../modules/OEE/pages/OeeDashboardPage'));
const DailyPlPage = lazy(() => import('../modules/DailyPL/pages/DailyPlPage'));
const AreaAccessPage = lazy(() => import('../modules/AreaAccess/pages/AreaAccessPage'));
const AccessoriesInspectionPage = lazy(() => import('../modules/AccessoriesInspection/pages/AccessoriesInspectionPage'));
const CctvDownloaderPage = lazy(() => import('../modules/CctvDownloader/pages/CctvDownloaderPage'));
const KnowledgeCenterPage = lazy(() => import('../modules/AiKnowledgeCenter/pages/KnowledgeCenterPage'));
const DigitalTwinPage = lazy(() => import('../modules/DigitalTwin/pages/DigitalTwinPage'));
const StoreWarehouse3DPreview = import.meta.env.DEV
  ? lazy(() => import('../modules/Store/components/StoreWarehouse3DPreview'))
  : null;

// Component สำหรับป้องกัน Route ที่ต้อง Login
const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  
  if (loading) return null;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  
  return children;
};

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <FeedbackProvider>
          <HashRouter>
            <AuthProvider>
              <GlobalAiAssistant />
              <Routes>
            <Route path="/login" element={
              <Suspense fallback={<div className="min-h-screen bg-slate-100 flex items-center justify-center">กำลังโหลด...</div>}>
                <Login />
              </Suspense>
            } />
            <Route path="/dashboard.html" element={<Navigate to="/" replace />} />
            <Route path="/app.html" element={<Navigate to="/" replace />} />
            
            {/* Employee Shuttle / Transport System */}
            <Route path="/transport/*" element={
              <ErrorBoundary>
                <Suspense fallback={<div className="min-h-screen bg-slate-100 flex items-center justify-center">กำลังโหลดระบบรถรับส่งพนักงาน...</div>}>
                  <TransportApp />
                </Suspense>
              </ErrorBoundary>
            } />

            {/* External Partner Portal (Isolated Layout without Internal Sidebar) */}
            <Route path="/partner-portal" element={
              <ErrorBoundary>
                <Suspense fallback={<div className="min-h-screen bg-slate-100 flex items-center justify-center">กำลังโหลดพอร์ทัลคู่ค้า...</div>}>
                  <StandalonePartnerPortalPage />
                </Suspense>
              </ErrorBoundary>
            } />

            {/* Standalone Executive Prototype Presentation Mode */}
            <Route path="/inbound-demo" element={
              <ErrorBoundary>
                <Suspense fallback={<div className="min-h-screen bg-slate-100 flex items-center justify-center">กำลังโหลดหน้าสาธิตระบบ Inbound Hub...</div>}>
                  <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-6">
                    <InboundHubPage />
                  </div>
                </Suspense>
              </ErrorBoundary>
            } />

            {/* Team Planner System (Full-Screen Layout) */}
            <Route path="/planner/*" element={
              <ProtectedRoute>
                <ErrorBoundary>
                  <Suspense fallback={<div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex items-center justify-center">กำลังโหลดระบบกระดานแผนงานและปฏิทินทีม...</div>}>
                    <TeamPlannerApp />
                  </Suspense>
                </ErrorBoundary>
              </ProtectedRoute>
            } />

            {/* MES Learning Hub (Engineering Academy - Dedicated Workspace) */}
            <Route path="/learning/*" element={
              <ErrorBoundary>
                <Suspense fallback={<div className="min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center font-bold">กำลังโหลดศูนย์เรียนรู้ MES Learning Hub...</div>}>
                  <LearningHubApp />
                </Suspense>
              </ErrorBoundary>
            } />

            {/* Dev-only Digital Twin 3D preview (stripped from production builds) */}
            {import.meta.env.DEV && (
              <>
                <Route path="/digital-twin-preview" element={
                  <ErrorBoundary>
                    <Suspense fallback={<div className="min-h-screen bg-slate-100 flex items-center justify-center">กำลังโหลด Digital Twin 3D Preview...</div>}>
                      <DigitalTwinPage demoMode />
                    </Suspense>
                  </ErrorBoundary>
                } />
                {StoreWarehouse3DPreview && (
                  <Route path="/store-3d-preview" element={
                    <ErrorBoundary>
                      <Suspense fallback={<div className="min-h-screen bg-slate-100 flex items-center justify-center">กำลังโหลด Store 3D Preview...</div>}>
                        <StoreWarehouse3DPreview />
                      </Suspense>
                    </ErrorBoundary>
                  } />
                )}
              </>
            )}


            {/* Protected Routes */}
            <Route path="/" element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
              <Route index element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 flex justify-center text-gray-500"><i className="fas fa-spinner fa-spin me-2"></i> กำลังโหลดหน้าแรก...</div>}>
                    <HomeDashboard />
                  </Suspense>
                </ErrorBoundary>
              } />
              
              <Route path="admin/users" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดโมดูล User Management...</div>}>
                    <UserManagement />
                  </Suspense>
                </ErrorBoundary>
              } />
              <Route path="system-settings" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบตั้งค่าข้อมูลหลัก...</div>}>
                    <SystemSettingsPage />
                  </Suspense>
                </ErrorBoundary>
              } />
              <Route path="blueprint" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดพิมพ์เขียวระบบโรงงาน...</div>}>
                    <SystemBlueprintPage />
                  </Suspense>
                </ErrorBoundary>
              } />
              <Route path="profile" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดโปรไฟล์ผู้ใช้งาน...</div>}>
                    <ProfilePage />
                  </Suspense>
                </ErrorBoundary>
              } />
              <Route path="paint-chem" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดโมดูลบันทึกเคมีสี...</div>}>
                    <PaintChemEntryPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="inbound-hub" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดศูนย์กลางรับสินค้าขาเข้า...</div>}>
                    <InboundHubPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="documents" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดศูนย์รวมเอกสาร (Document Center)...</div>}>
                    <DocumentCenterPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="ai-knowledge-center" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดคลังความรู้ AI Knowledge Center...</div>}>
                    <KnowledgeCenterPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="store/*" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบบริหารคลังสินค้า (Store Management)...</div>}>
                    <StoreApp />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="requisition" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบขอเบิกพัสดุออนไลน์ (Material Requisition)...</div>}>
                    <StoreApp forceRequisitionOnly />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="utility" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบติดตามการใช้พลังงาน (Utility & Energy)...</div>}>
                    <UtilityDashboardPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="forklift" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบจองและติดตามรถโฟล์คลิฟท์ (Forklift Command)...</div>}>
                    <ForkliftPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="forklift/scan" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบสแกน QR รถโฟล์คลิฟท์...</div>}>
                    <ForkliftPage initialTabOverride="scan" />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="daily-log" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดสมุดบันทึกกะและสุขภาพใจ...</div>}>
                    <DailyLogPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="mood-report" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดรายงาน Mood Insight Report...</div>}>
                    <DailyLogPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="fleet-log" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบบัญชีเที่ยวรถและค่าขนส่ง...</div>}>
                    <FleetLogPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="production" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบควบคุมการผลิตและคลังสินค้า...</div>}>
                    <ProductionPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="scan-barcode" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดสถานีสแกนบาร์โค้ด...</div>}>
                    <ScanBarcodePage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="pe" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดศูนย์วิศวกรรมและซ่อมบำรุง (PE)...</div>}>
                    <PeEnterprisePage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="pe/request" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบแจ้งซ่อมและเครื่องจักรหยุด...</div>}>
                    <PeRequestPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="pe/tech" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดพอร์ทัลช่างซ่อมบำรุง...</div>}>
                    <PeTechMobilePage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="qms" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบบริหารจัดการคุณภาพ (iQMS)...</div>}>
                    <QmsPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="iqs" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบตรวจสอบคุณภาพ 100% (IQS)...</div>}>
                    <IqsInspectionPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="manpower" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบบริหารจัดการกำลังคน (Manpower)...</div>}>
                    <ManpowerPage section="operations" />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="manpower/grading" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบประเมินเกรดพนักงาน 4 มิติ...</div>}>
                    <ManpowerPage section="grading" />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="manpower/holidays" element={<Navigate to="/system-settings?tab=holidays" replace />} />

              <Route path="manpower/skills" element={<Navigate to="/manpower/grading?view=skills" replace />} />

              <Route path="manpower/master" element={<Navigate to="/manpower?tab=master" replace />} />

              <Route path="audit-5s" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบตรวจประเมินกิจกรรม 5ส...</div>}>
                    <Audit5sPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="planning" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบ Daily Command Center (Planning)...</div>}>
                    <DailyPlanningPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="sales" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบ Sales &amp; Shipping Schedule...</div>}>
                    <SalesPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="shipping" element={<Navigate to="/sales?tab=shipping" replace />} />

              <Route path="loading-report" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบตรวจสอบตู้สินค้า C-TPAT...</div>}>
                    <LoadingReportPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="auto-invoice" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบออกเอกสาร Auto Invoice...</div>}>
                    <AutoInvoicePage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="management" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลด Management Dashboard &amp; Production Planning...</div>}>
                    <ManagementPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="oee" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลด OEE &amp; Cost Monitoring Dashboard...</div>}>
                    <OeeDashboardPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="daily-pl" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบ Daily P&amp;L &amp; Financial Statements...</div>}>
                    <DailyPlPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="area-access" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบ Area Access Log...</div>}>
                    <AreaAccessPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="accessories-inspection" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบ Accessories Inspection...</div>}>
                    <AccessoriesInspectionPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="cctv-downloader" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลดระบบ CCTV Downloader...</div>}>
                    <CctvDownloaderPage />
                  </Suspense>
                </ErrorBoundary>
              } />

              <Route path="digital-twin" element={
                <ErrorBoundary>
                  <Suspense fallback={<div className="p-8 text-gray-500">กำลังโหลด Digital Twin 3D (Beta)...</div>}>
                    <DigitalTwinPage />
                  </Suspense>
                </ErrorBoundary>
              } />
              
              <Route path="*" element={<Navigate to="/" replace />} />

            </Route>
          </Routes>
        </AuthProvider>
      </HashRouter>
      </FeedbackProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
