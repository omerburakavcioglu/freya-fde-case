import { Brand } from "@/components/states";
import { LoginForm } from "./form";

export default async function Page({ searchParams }: { searchParams: Promise<{ rol?: string }> }) {
  const { rol } = await searchParams;
  return (
    <main className="gate stack">
      <Brand />
      <h1>Giriş</h1>
      <p className="muted">{rol === "kurye" ? "Bu sayfa kurye oturumu ister." : rol === "banka" ? "Bu sayfa banka oturumu ister." : "Banka ya da kurye erişim kodunuzu girin."}</p>
      <LoginForm />
      <p className="small muted">Sentetik verili demo. Gerçek müşteri aranmaz.</p>
    </main>
  );
}
