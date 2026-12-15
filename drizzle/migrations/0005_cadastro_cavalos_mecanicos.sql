CREATE TABLE public.cavalos_mecanicos (
  codigo text PRIMARY KEY,
  criado_em timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cavalos_mecanicos TO anon, authenticated;
GRANT ALL ON public.cavalos_mecanicos TO service_role;
ALTER TABLE public.cavalos_mecanicos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Acesso sem login" ON public.cavalos_mecanicos FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

COMMENT ON TABLE public.parametros IS 'DEPRECATED: subgrupo_rateio_reboque foi substituído pelo cadastro manual em cavalos_mecanicos';

-- Só aceita M que existe nos dados importados e que não está na outra lista.
CREATE OR REPLACE FUNCTION public.validar_semirreboque() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.codigo := btrim(NEW.codigo);
  IF NOT EXISTS (SELECT 1 FROM public.custos_lancamentos c WHERE c.codigo = NEW.codigo)
     AND NOT EXISTS (SELECT 1 FROM public.maquinas_movimento m WHERE m.codigo = NEW.codigo) THEN
    RAISE EXCEPTION 'O M % não existe nos dados importados.', NEW.codigo;
  END IF;
  IF TG_TABLE_NAME = 'semirreboques' AND EXISTS (SELECT 1 FROM public.cavalos_mecanicos k WHERE k.codigo = NEW.codigo) THEN
    RAISE EXCEPTION 'O M % já está marcado como cavalo mecânico.', NEW.codigo;
  END IF;
  IF TG_TABLE_NAME = 'cavalos_mecanicos' AND EXISTS (SELECT 1 FROM public.semirreboques s WHERE s.codigo = NEW.codigo) THEN
    RAISE EXCEPTION 'O M % já está marcado como semirreboque.', NEW.codigo;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER cavalos_mecanicos_validar BEFORE INSERT OR UPDATE ON public.cavalos_mecanicos
FOR EACH ROW EXECUTE FUNCTION public.validar_semirreboque();

CREATE OR REPLACE FUNCTION public.ler_rateio_reboque(p_competencias uuid[], p_coligada text DEFAULT NULL)
RETURNS json LANGUAGE sql STABLE SET search_path = public AS $$
  WITH custos AS (
    SELECT coalesce((SELECT v.codigo_km FROM public.vinculo_manual v WHERE v.codigo_custo = c.codigo), c.codigo) AS codigo,
           sum(c.saldo) AS valor
    FROM public.custos_lancamentos c
    WHERE c.competencia_id = ANY (p_competencias)
      AND c.codigo IS NOT NULL AND NOT c.excluir_calculo
      AND (p_coligada IS NULL OR c.coligada = p_coligada)
    GROUP BY 1
  ),
  cavalos AS (
    SELECT k.codigo,
           coalesce((
             SELECT sum(m.quantidade) FROM public.maquinas_movimento m
             WHERE m.codigo = k.codigo AND m.competencia_id = ANY (p_competencias) AND m.unidade = 'KM'
               AND (p_coligada IS NULL OR EXISTS (SELECT 1 FROM custos x WHERE x.codigo = k.codigo))
           ), 0) AS km
    FROM public.cavalos_mecanicos k
  ),
  tot AS (
    SELECT coalesce((SELECT sum(c.valor) FROM custos c JOIN public.semirreboques s ON s.codigo = c.codigo), 0) AS custo,
           coalesce((SELECT sum(k.km) FROM cavalos k), 0) AS km
  ),
  taxa AS (
    SELECT t.custo, t.km,
           CASE WHEN t.km > 0 THEN t.custo / t.km ELSE 0 END AS taxa,
           CASE WHEN t.km > 0 THEN 0 ELSE t.custo END AS nao_rateado
    FROM tot t
  )
  SELECT json_build_object(
    'custo_semirreboques', x.custo,
    'km_cavalos', x.km,
    'taxa', x.taxa,
    'nao_rateado', x.nao_rateado,
    'semirreboques', (
      SELECT coalesce(json_agg(json_build_object(
        'codigo', s.codigo,
        'nome', coalesce((SELECT max(m.maquina) FROM public.maquinas_movimento m WHERE m.codigo = s.codigo),
                         (SELECT max(c.nomecusto) FROM public.custos_lancamentos c WHERE c.codigo = s.codigo)),
        'tipo', (SELECT max(m.tipo) FROM public.maquinas_movimento m WHERE m.codigo = s.codigo),
        'custo', coalesce(c.valor, 0),
        'tem_custo', c.codigo IS NOT NULL,
        'cadastrado', EXISTS (SELECT 1 FROM public.custos_lancamentos l WHERE l.codigo = s.codigo)
                   OR EXISTS (SELECT 1 FROM public.maquinas_movimento m WHERE m.codigo = s.codigo)
      ) ORDER BY s.codigo), '[]'::json)
      FROM public.semirreboques s LEFT JOIN custos c ON c.codigo = s.codigo
    ),
    'cavalos', (
      SELECT coalesce(json_agg(json_build_object(
        'codigo', k.codigo,
        'nome', coalesce((SELECT max(m.maquina) FROM public.maquinas_movimento m WHERE m.codigo = k.codigo),
                         (SELECT max(c.nomecusto) FROM public.custos_lancamentos c WHERE c.codigo = k.codigo)),
        'tipo', (SELECT max(m.tipo) FROM public.maquinas_movimento m WHERE m.codigo = k.codigo),
        'km', k.km,
        'custo_reboque', k.km * x.taxa,
        'cadastrado', EXISTS (SELECT 1 FROM public.custos_lancamentos l WHERE l.codigo = k.codigo)
                   OR EXISTS (SELECT 1 FROM public.maquinas_movimento m WHERE m.codigo = k.codigo)
      ) ORDER BY k.codigo), '[]'::json)
      FROM cavalos k
    )
  )
  FROM taxa x;
$$;