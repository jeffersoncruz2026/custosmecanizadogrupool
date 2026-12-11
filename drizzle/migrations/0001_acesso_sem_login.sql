DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['competencias','custos_lancamentos','maquinas_movimento','mapa_unidades','vinculo_manual','visoes','visao_colunas','visao_coluna_itens'] LOOP
    EXECUTE format('DROP POLICY "Usuarios autenticados" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Acesso sem login" ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true)', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO anon', t);
  END LOOP;
END $$;

GRANT SELECT ON public.v_custos_agregados, public.v_custos_por_maquina, public.v_rateios, public.v_descricoes TO anon;
GRANT EXECUTE ON FUNCTION public.salvar_visao(uuid, text, jsonb) TO anon;
GRANT EXECUTE ON FUNCTION public.definir_visao_padrao(uuid) TO anon;