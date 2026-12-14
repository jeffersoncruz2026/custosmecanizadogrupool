CREATE OR REPLACE FUNCTION public.ler_analise(p_competencia uuid)
RETURNS json
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT json_build_object(
    'agregados', (SELECT coalesce(json_agg(a ORDER BY a.codigo, a.descricao_contabil, a.coligada, a.excluir_calculo, a.complemento), '[]'::json)
                  FROM public.v_custos_agregados a WHERE a.competencia_id = p_competencia),
    'rateios', (SELECT coalesce(json_agg(r ORDER BY r.nomecusto, r.coligada), '[]'::json)
                FROM public.v_rateios r WHERE r.competencia_id = p_competencia),
    'custos', (SELECT coalesce(json_agg(c ORDER BY c.codigo, c.coligada), '[]'::json)
               FROM public.v_custos_por_maquina c WHERE c.competencia_id = p_competencia),
    'movimentos', (SELECT coalesce(json_agg(m ORDER BY m.id), '[]'::json)
                   FROM public.maquinas_movimento m WHERE m.competencia_id = p_competencia)
  );
$$;

CREATE OR REPLACE FUNCTION public.ler_evolucao()
RETURNS json
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT json_build_object(
    'custos', (SELECT coalesce(json_agg(json_build_object(
                 'competencia_id', c.competencia_id, 'codigo', c.codigo, 'coligada', c.coligada,
                 'valor', c.valor, 'litros', c.litros) ORDER BY c.competencia_id, c.codigo, c.coligada), '[]'::json)
               FROM public.v_custos_por_maquina c),
    'movimentos', (SELECT coalesce(json_agg(m ORDER BY m.id), '[]'::json) FROM public.maquinas_movimento m)
  );
$$;

REVOKE ALL ON FUNCTION public.ler_analise(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ler_evolucao() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ler_analise(uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.ler_evolucao() TO anon, authenticated, service_role;