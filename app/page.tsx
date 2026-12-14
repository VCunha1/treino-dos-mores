import { redirect } from "next/navigation";

// O proxy redireciona usuários autenticados para /inicio; os demais vão ao login.
export default function Home() {
  redirect("/entrar");
}
