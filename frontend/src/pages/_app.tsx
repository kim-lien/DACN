import type { AppProps } from "next/app";
import "../styles/globals.css";
import 'leaflet/dist/leaflet.css';
import '../styles/support-workspace.css';
import ManagementShell from '../components/layout/ManagementShell';

export default function App({ Component, pageProps, router }: AppProps) {
  const role = router.pathname.startsWith('/admin/') ? 'admin' : router.pathname.startsWith('/staff/') ? 'staff' : null;
  return role ? <ManagementShell key={role} role={role}><Component {...pageProps} /></ManagementShell> : <Component {...pageProps} />;
}
