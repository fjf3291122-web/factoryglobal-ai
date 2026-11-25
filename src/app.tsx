import { Routes, Route, Navigate, useParams } from "react-router-dom";
import { Layout } from "@/components/Layout";
import NotFoundPage from "@/pages/NotFoundPage/NotFoundPage";
import DashboardPage from "@/pages/DashboardPage/DashboardPage";
import ProjectDetailPage from "@/pages/ProjectDetailPage/ProjectDetailPage";
import MarketResearchPage from "@/pages/MarketResearchPage/MarketResearchPage";
import EditingScriptPage from "@/pages/EditingScriptPage/EditingScriptPage";
import VideoCoverPage from "@/pages/VideoCoverPage/VideoCoverPage";
import TranslationPage from "@/pages/TranslationPage/TranslationPage";
import ContentProductionPage from "@/pages/ContentProductionPage/ContentProductionPage";
import BrandStrategyPage from "@/pages/BrandStrategyPage/BrandStrategyPage";
import AccountSetupPage from "@/pages/AccountSetupPage/AccountSetupPage";
import ReviewFeedbackPage from "@/pages/ReviewFeedbackPage/ReviewFeedbackPage";
import AssetsPage from "@/pages/AssetsPage/AssetsPage";
import AssetSectionPage from "@/pages/AssetsPage/AssetSectionPage";
import CategoryCenterPage from "@/pages/AssetsPage/CategoryCenterPage";
import MaterialsPage from "@/pages/MaterialsPage/MaterialsPage";
import MeetingLogPage from "@/pages/MeetingLogPage/MeetingLogPage";
import ProductManualPage from "@/pages/ProductManualPage/ProductManualPage";
import LeadsPage from "@/pages/LeadsPage/LeadsPage";
import HelpPage from "@/pages/HelpPage/HelpPage";
import HelpTopicPage from "@/pages/HelpPage/HelpTopicPage";
import TeamBoardPage from "@/pages/TeamPage/TeamBoardPage";
import MyTasksPage from "@/pages/TeamPage/MyTasksPage";
import ProjectBoardPage from "@/pages/TeamPage/ProjectBoardPage";

function ShootingScriptRedirect() {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={`/projects/${id}/content-production?tab=shooting`} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="team" element={<TeamBoardPage />} />
        <Route path="team/my-tasks" element={<MyTasksPage />} />
        <Route path="assets" element={<AssetsPage />} />
        <Route path="assets/category" element={<CategoryCenterPage />} />
        <Route path="assets/:section" element={<AssetSectionPage />} />
        <Route path="help" element={<HelpPage />} />
        <Route path="help/:topic" element={<HelpTopicPage />} />
        <Route path="materials" element={<MaterialsPage />} />
        <Route path="projects/:id" element={<ProjectDetailPage />} />
        <Route path="projects/:id/board" element={<ProjectBoardPage />} />
        <Route path="projects/:id/brand-strategy" element={<BrandStrategyPage />} />
        <Route path="projects/:id/content-production" element={<ContentProductionPage />} />
        <Route path="projects/:id/account-setup" element={<AccountSetupPage />} />
        <Route path="projects/:id/review-feedback" element={<ReviewFeedbackPage />} />
        <Route path="projects/:id/market-research" element={<MarketResearchPage />} />
        <Route path="projects/:id/shooting-script" element={<ShootingScriptRedirect />} />
        <Route path="projects/:id/editing-script" element={<EditingScriptPage />} />
        <Route path="projects/:id/video-cover" element={<VideoCoverPage />} />
        <Route path="projects/:id/translation" element={<TranslationPage />} />
        <Route path="projects/:id/meeting-log" element={<MeetingLogPage />} />
        <Route path="projects/:id/product-manual" element={<ProductManualPage />} />
        <Route path="projects/:id/leads" element={<LeadsPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
