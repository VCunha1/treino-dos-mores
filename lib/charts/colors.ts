/**
 * Cores dos gráficos, validadas com o validador de paleta (modo escuro,
 * superfície #272727): "você" (#B98625) e "par" (#3D8BD9) passam faixa de
 * luminosidade, croma, separação para daltonismo (ΔE 24,8) e contraste ≥ 3:1.
 * Séries únicas usam o amarelo principal da marca.
 *
 * Fica fora de módulos "use client" para poder ser importado por Server Components.
 */
export const SERIES_COLORS = { single: "#E5AE36", me: "#B98625", partner: "#3D8BD9" } as const;
