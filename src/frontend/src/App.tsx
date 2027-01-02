import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth, type Role } from "./lib/auth";
import { Shell } from "./components/Shell";
import { Login } from "./pages/Login";
import { Spinner } from "./components/ui";

import { CustomerOverview } from "./pages/customer/Overview";
import { CustomerConsents } from "./pages/customer/Consents";
import { CustomerActivity } from "./pages/customer/Activity";
import { CustomerCkyc } from "./pages/customer/Ckyc";

import { BankDashboard } from "./pages/bank/Dashboard";
import { BankAlerts } from "./pages/bank/Alerts";
import { BankLive } from "./pages/bank/Live";
import { BankMules } from "./pages/bank/Mules";
import { BankRegistry } from "./pages/bank/Registry";
import { BankRemittances } from "./pages/bank/Remittances";
import { BankThresholds } from "./pages/bank/Thresholds";
import { BankRfi } from "./pages/bank/Rfi";
import { BankAi } from "./pages/bank/Ai";
import { LogsPage } from "./pages/Logs";

import { AdminOverview } from "./pages/admin/Overview";
import { AdminRfi } from "./pages/admin/Rfi";
import { AdminRegistry } from "./pages/admin/Registry";
import { AdminAi } from "./pages/admin/Ai";
import { AdminSecurity } from "./pages/admin/Security";
import { AdminAccess } from "./pages/admin/Access";

const HOME: Record<Role, string> = {
  customer: "/app/customer",
  bank: "/app/bank",
  admin: "/app/admin",
};

function Guard({ portal, children }: { portal: Role; children: React.ReactNode }) {
  const { user, ready } = useAuth();
  if (!ready) return <div className="p-10"><Spinner label="Restoring session…" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== portal) return <Navigate to={HOME[user.role]} replace />;
  return <Shell portal={portal}>{children}</Shell>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route path="/app/customer" element={<Guard portal="customer"><CustomerOverview /></Guard>} />
      <Route path="/app/customer/consents" element={<Guard portal="customer"><CustomerConsents /></Guard>} />
      <Route path="/app/customer/activity" element={<Guard portal="customer"><CustomerActivity /></Guard>} />
      <Route path="/app/customer/ckyc" element={<Guard portal="customer"><CustomerCkyc /></Guard>} />

      <Route path="/app/bank" element={<Guard portal="bank"><BankDashboard /></Guard>} />
      <Route path="/app/bank/alerts" element={<Guard portal="bank"><BankAlerts /></Guard>} />
      <Route path="/app/bank/live" element={<Guard portal="bank"><BankLive /></Guard>} />
      <Route path="/app/bank/mules" element={<Guard portal="bank"><BankMules /></Guard>} />
      <Route path="/app/bank/registry" element={<Guard portal="bank"><BankRegistry /></Guard>} />
      <Route path="/app/bank/remittances" element={<Guard portal="bank"><BankRemittances /></Guard>} />
      <Route path="/app/bank/thresholds" element={<Guard portal="bank"><BankThresholds /></Guard>} />
      <Route path="/app/bank/rfi" element={<Guard portal="bank"><BankRfi /></Guard>} />
      <Route path="/app/bank/ai" element={<Guard portal="bank"><BankAi /></Guard>} />
      <Route path="/app/bank/logs" element={<Guard portal="bank"><LogsPage /></Guard>} />

      <Route path="/app/admin" element={<Guard portal="admin"><AdminOverview /></Guard>} />
      <Route path="/app/admin/rfi" element={<Guard portal="admin"><AdminRfi /></Guard>} />
      <Route path="/app/admin/registry" element={<Guard portal="admin"><AdminRegistry /></Guard>} />
      <Route path="/app/admin/ai" element={<Guard portal="admin"><AdminAi /></Guard>} />
      <Route path="/app/admin/logs" element={<Guard portal="admin"><LogsPage /></Guard>} />
      <Route path="/app/admin/security" element={<Guard portal="admin"><AdminSecurity /></Guard>} />
      <Route path="/app/admin/access" element={<Guard portal="admin"><AdminAccess /></Guard>} />

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
