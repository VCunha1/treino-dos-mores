import type { Metadata } from "next";
import Link from "next/link";
import { BrandLockup } from "@/components/layout/brand";
import { publicEnv } from "@/lib/env";

export const metadata: Metadata = { title: "Privacidade e LGPD" };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2">
      <h2 className="font-display text-xl font-semibold uppercase tracking-wide">{title}</h2>
      <div className="grid gap-2 text-sm leading-relaxed text-muted [&_strong]:text-foreground">{children}</div>
    </section>
  );
}

export default function Page() {
  return (
    <main className="mx-auto grid max-w-2xl gap-8 px-5 py-10">
      <header className="grid gap-3">
        <Link href="/" aria-label="Início"><BrandLockup /></Link>
        <h1 className="font-display text-3xl font-bold uppercase tracking-wide">Privacidade e LGPD</h1>
        <p className="text-sm text-muted">
          Como o TREINO DOS MORES trata seus dados pessoais, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018).
        </p>
      </header>

      <Section title="Quais dados tratamos">
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Conta:</strong> e-mail, nome de exibição e foto (opcional).</li>
          <li><strong>Treino:</strong> planejamentos, sessões, séries, cargas, repetições, metas e recordes.</li>
          <li><strong>Perfil físico (opcional):</strong> data de nascimento, altura, peso e limitações que você informar.</li>
          <li><strong>Cycle Sync (opcional):</strong> datas de menstruação, sintomas, disposição e observações. São dados pessoais sensíveis (art. 11) e só são tratados com o seu consentimento, ao ativar o módulo.</li>
          <li><strong>AI Coach (opcional):</strong> as conversas e as sugestões que você aceitou ou recusou.</li>
          <li><strong>Refeições (opcional):</strong> fotos dos pratos, observações e a estimativa de calorias gerada pela IA.</li>
        </ul>
      </Section>

      <Section title="Para que usamos">
        <p>Para fazer o app funcionar: guardar e mostrar seus treinos, calcular sua evolução, permitir o treino em casal e enviar as notificações que você escolheu. Não vendemos dados, não exibimos publicidade e não usamos seus dados para outras finalidades.</p>
      </Section>

      <Section title="O que seu par vê">
        <p>Ao vincular as contas, seu par pode ver a sua atividade de treino, estatísticas, recordes e planos, conforme as opções em <strong>Casal</strong>, que você pode desligar a qualquer momento.</p>
        <p>Quem administra os treinos do casal pode editar os planejamentos do outro, mas <strong>não tem acesso</strong> a dados de saúde, perfil físico, Cycle Sync nem observações pessoais.</p>
        <p>Do Cycle Sync, seu par só vê as categorias que você autorizar (fase estimada, previsão, sintomas recentes, resumo de disposição). Tudo começa desligado, nunca inclui suas observações e pode ser revogado na hora. Cada mudança de permissão fica registrada para você consultar.</p>
        <p>Suas refeições aparecem para o seu par, a menos que você marque &ldquo;só eu&rdquo; ao registrar (ou depois, no menu da refeição). Refeições &ldquo;só eu&rdquo; e suas fotos ficam inacessíveis para o par.</p>
        <p>Notificações nunca contêm dados de saúde nem do ciclo.</p>
      </Section>

      <Section title="AI Coach e provedor de IA">
        <p>
          Quando você envia uma mensagem ao AI Coach, o servidor envia ao provedor de IA (atualmente a Anthropic, com servidores fora do Brasil) somente as categorias de dados que você marcou naquela conversa. Dados físicos e do Cycle Sync ficam desmarcados por padrão, e o ciclo só pode ser incluído se você também autorizar em Cycle Sync › Privacidade. Observações pessoais nunca são enviadas.
        </p>
        <p>O AI Coach não faz diagnósticos e nunca altera seus treinos sozinho: toda sugestão precisa da sua confirmação.</p>
        <p>Ao registrar uma refeição, a foto (reduzida e sem metadados como localização) e a sua observação são enviadas ao mesmo provedor para estimar calorias e gerar um comentário. As estimativas são aproximadas e não substituem um nutricionista.</p>
      </Section>

      <Section title="Segurança">
        <p>As permissões são verificadas no servidor e no banco de dados (Row Level Security), não apenas na interface. Cada casal fica isolado dos demais. Chaves privadas ficam somente no servidor.</p>
      </Section>

      <Section title="Seus direitos">
        <p>Você pode, a qualquer momento:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>acessar e corrigir seus dados no próprio app;</li>
          <li>revogar consentimentos e compartilhamentos (Casal, Cycle Sync › Privacidade);</li>
          <li>excluir todos os registros do ciclo (Cycle Sync › Privacidade);</li>
          <li>excluir conversas do AI Coach;</li>
          <li>excluir refeições e suas fotos (Refeições);</li>
          <li>excluir sua conta e todos os dados vinculados (Configurações › Conta).</li>
        </ul>
      </Section>

      <Section title="Retenção">
        <p>Os dados ficam guardados enquanto a conta existir. Ao excluir a conta, seus dados são apagados do banco. Ao desfazer o vínculo do casal, o par deixa de ter acesso aos seus dados.</p>
      </Section>

      <Section title="Contato">
        {publicEnv.privacyContact ? (
          <p>Dúvidas ou pedidos sobre seus dados: <strong>{publicEnv.privacyContact}</strong>.</p>
        ) : (
          <p>O contato do responsável por esta instalação ainda não foi configurado.</p>
        )}
      </Section>

      <p className="text-xs text-subtle">
        <Link href="/entrar" className="text-primary">Voltar ao app</Link>
      </p>
    </main>
  );
}
