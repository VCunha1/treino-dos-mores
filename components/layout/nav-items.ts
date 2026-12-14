import {
  Bell, Bot, CalendarHeart, ChartLine, Dumbbell, HeartHandshake, History, House, Library,
  ListChecks, Settings, Target, Users, Utensils,
} from "lucide-react";

export const primaryNav = [
  { href: "/inicio", label: "Início", icon: House },
  { href: "/planejamento", label: "Planos", icon: ListChecks },
  { href: "/treino", label: "Treinar", icon: Dumbbell, highlight: true },
  { href: "/evolucao", label: "Evolução", icon: ChartLine },
  { href: "/mais", label: "Mais", icon: Users },
] as const;

export const secondaryNav = [
  { href: "/juntos", label: "Treinar juntos", icon: HeartHandshake, description: "Sessão compartilhada em tempo real" },
  { href: "/historico", label: "Histórico", icon: History, description: "Todos os treinos concluídos" },
  { href: "/refeicoes", label: "Refeições", icon: Utensils, description: "Foto do prato, calorias e comentário da IA" },
  { href: "/metas", label: "Metas", icon: Target, description: "Objetivos individuais e do casal" },
  { href: "/coach", label: "AI Coach", icon: Bot, description: "Análises e sugestões com seus dados" },
  { href: "/ciclo", label: "Cycle Sync", icon: CalendarHeart, description: "Registro privado do ciclo", cycle: true },
  { href: "/exercicios", label: "Exercícios", icon: Library, description: "Biblioteca e exercícios personalizados" },
  { href: "/notificacoes", label: "Notificações", icon: Bell, description: "Atividades e avisos" },
  { href: "/casal", label: "Casal", icon: Users, description: "Convite, vínculo e permissões" },
  { href: "/configuracoes", label: "Configurações", icon: Settings, description: "Perfil, privacidade e conta" },
] as const;
