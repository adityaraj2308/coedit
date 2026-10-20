import { useAppModel } from "./hooks/useAppModel";
import { Toast } from "./ui";
import Landing from "./Landing";
import AuthPage from "./pages/AuthPage";
import PublicDocumentPage from "./pages/PublicDocumentPage";
import WorkspacePage from "./pages/WorkspacePage";
export default function App() {
  const model = useAppModel();
  const { route, user, demo, go } = model;
  if (route === "landing" && !user)
    return (
      <>
        <Landing onAuth={() => go("login")} onDemo={() => go("demo")} />
        <Toast message={model.toast} />
      </>
    );
  if (
    (!user && (route === "login" || route === "register")) ||
    route === "verification-pending" ||
    route === "forgot-password" ||
    route.startsWith("verify/") ||
    route.startsWith("reset/") ||
    (!user && !demo && !route.startsWith("share/"))
  )
    return <AuthPage {...model} />;
  if (route.startsWith("share/")) return <PublicDocumentPage {...model} />;
  return <WorkspacePage {...model} />;
}
