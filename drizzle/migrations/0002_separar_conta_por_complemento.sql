CREATE TABLE public.contas_por_complemento (
  descricao_contabil text PRIMARY KEY,
  criado_em timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contas_por_complemento TO anon, authenticated;
GRANT ALL ON public.contas_por_complemento TO service_role;
ALTER TABLE public.contas_por_complemento ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Acesso livre a contas_por_complemento" ON public.contas_por_complemento
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- Complemento sem a data do fim, para a regra valer em qualquer mês.
CREATE OR REPLACE FUNCTION public.normalizar_complemento(c text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT coalesce(nullif(btrim(regexp_replace(coalesce(c, ''), '\s*-\s*\d{1,2}/\d{1,2}/\d{2,4}\s*$', '')), ''), '(sem complemento)')
$$;
GRANT EXECUTE ON FUNCTION public.normalizar_complemento(text) TO anon, authenticated, service_role;

CREATE OR REPLACE VIEW public.v_custos_agregados WITH (security_invoker = true) AS
SELECT l.competencia_id,
  l.codigo,
  l.coligada,
  l.descricao_contabil,
  l.excluir_calculo,
  sum(l.saldo) AS valor,
  sum(CASE WHEN l.descricao_contabil = 'COMBUSTIVEIS E LUBRIFICANTES' AND l.codund = 'L' THEN l.quantidade ELSE 0 END) AS litros,
  count(*)::integer AS linhas,
  CASE WHEN s.descricao_contabil IS NOT NULL THEN public.normalizar_complemento(l.complemento) END AS complemento
FROM public.custos_lancamentos l
LEFT JOIN public.contas_por_complemento s ON s.descricao_contabil = l.descricao_contabil
GROUP BY l.competencia_id, l.codigo, l.coligada, l.descricao_contabil, l.excluir_calculo,
  CASE WHEN s.descricao_contabil IS NOT NULL THEN public.normalizar_complemento(l.complemento) END;

CREATE VIEW public.v_complementos WITH (security_invoker = true) AS
SELECT DISTINCT l.descricao_contabil, public.normalizar_complemento(l.complemento) AS complemento
FROM public.custos_lancamentos l
JOIN public.contas_por_complemento s ON s.descricao_contabil = l.descricao_contabil
WHERE NOT l.excluir_calculo;
GRANT SELECT ON public.v_complementos TO anon, authenticated, service_role;