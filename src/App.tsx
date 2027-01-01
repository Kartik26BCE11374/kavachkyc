import { Route, Routes } from 'react-router-dom';
import { PortalShell } from './components/layout/PortalShell';
import { Landing } from './pages/Landing';
import { NotFound } from './pages/NotFound';
import { CustomerOverview } from './pages/customer/CustomerOverview';
import { CustomerKyc } from './pages/customer/CustomerKyc';
import { CustomerConsent } from './pages/customer/CustomerConsent';
import { CustomerLedger } from './pages/customer/CustomerLedger';
import { BankOverview } from './pages/bank/BankOverview';
import { AlertsPage } from './pages/bank/AlertsPage';
import { BankRemittance } from './pages/bank/BankRemittance';
import { BankRegistry } from './pages/bank/BankRegistry';
import { BankRfis } from './pages/bank/BankRfis';
import { AdminOverview } from './pages/admin/AdminOverview';
import { AdminBanks } from './pages/admin/AdminBanks';
import { AdminRfis } from './pages/admin/AdminRfis';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route element={<PortalShell />}>
        <Route path="/customer" element={<CustomerOverview />} />
        <Route path="/customer/kyc" element={<CustomerKyc />} />
        <Route path="/customer/consent" element={<CustomerConsent />} />
        <Route path="/customer/ledger" element={<CustomerLedger />} />

        <Route path="/bank" element={<BankOverview />} />
        <Route path="/bank/alerts" element={<AlertsPage />} />
        <Route path="/bank/remittance" element={<BankRemittance />} />
        <Route path="/bank/registry" element={<BankRegistry />} />
        <Route path="/bank/rfis" element={<BankRfis />} />

        <Route path="/admin" element={<AdminOverview />} />
        <Route path="/admin/banks" element={<AdminBanks />} />
        <Route path="/admin/rfis" element={<AdminRfis />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
