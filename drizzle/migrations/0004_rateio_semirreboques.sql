CREATE TABLE public.semirreboques (
  codigo text PRIMARY KEY,
  criado_em timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.semirreboques TO anon, authenticated;
GRANT ALL ON public.semirreboques TO service_role;
ALTER TABLE public.semirreboques ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Acesso sem login" ON public.semirreboques FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.parametros (
  chave text PRIMARY KEY,
  valor text NOT NULL
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.parametros TO anon, authenticated;
GRANT ALL ON public.parametros TO service_role;
ALTER TABLE public.parametros ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Acesso sem login" ON public.parametros FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
INSERT INTO public.parametros (chave, valor) VALUES ('subgrupo_rateio_reboque', 'CAVALO MECÂNICO');

CREATE INDEX custos_codigo_idx ON public.custos_lancamentos (codigo);
CREATE INDEX maquinas_codigo_idx ON public.maquinas_movimento (codigo);

-- Só aceita M que já existe nos dados importados.
CREATE FUNCTION public.validar_semirreboque() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.codigo := btrim(NEW.codigo);
  IF NOT EXISTS (SELECT 1 FROM public.custos_lancamentos c WHERE c.codigo = NEW.codigo)
     AND NOT EXISTS (SELECT 1 FROM public.maquinas_movimento m WHERE m.codigo = NEW.codigo) THEN
    RAISE EXCEPTION 'O M % não existe nos dados importados.', NEW.codigo;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER semirreboques_validar BEFORE INSERT OR UPDATE ON public.semirreboques
FOR EACH ROW EXECUTE FUNCTION public.validar_semirreboque();

-- Compara nomes de subgrupo sem diferenciar acentos nem maiúsculas.
CREATE FUNCTION public.sem_acento(t text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT upper(translate(btrim(coalesce(t, '')),
    'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ',
    'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC'));
$$;

CREATE VIEW public.v_patrimonios WITH (security_invoker = true) AS
SELECT x.codigo,
       coalesce(max(x.nome) FILTER (WHERE x.origem = 1), max(x.nome)) AS nome,
       max(x.tipo) AS tipo
FROM (
  SELECT m.codigo, m.maquina AS nome, m.tipo, 1 AS origem FROM public.maquinas_movimento m
  UNION ALL
  SELECT c.codigo, max(c.nomecusto), NULL, 2 FROM public.custos_lancamentos c WHERE c.codigo IS NOT NULL GROUP BY c.codigo
) x
GROUP BY x.codigo;
GRANT SELECT ON public.v_patrimonios TO anon, authenticated, service_role;

-- Rateio do custo dos semirreboques pelo km dos cavalos, nos meses e na coligada escolhidos.
CREATE FUNCTION public.ler_rateio_reboque(p_competencias uuid[], p_coligada text DEFAULT NULL)
RETURNS json LANGUAGE sql STABLE SET search_path = public AS $$
  WITH par AS (
    SELECT coalesce((SELECT p.valor FROM public.parametros p WHERE p.chave = 'subgrupo_rateio_reboque'), 'CAVALO MECÂNICO') AS subgrupo
  ),
  custos AS (
    SELECT coalesce((SELECT v.codigo_km FROM public.vinculo_manual v WHERE v.codigo_custo = c.codigo), c.codigo) AS codigo,
           sum(c.saldo) AS valor
    FROM public.custos_lancamentos c
    WHERE c.competencia_id = ANY (p_competencias)
      AND c.codigo IS NOT NULL AND NOT c.excluir_calculo
      AND (p_coligada IS NULL OR c.coligada = p_coligada)
    GROUP BY 1
  ),
  cavalos AS (
    SELECT m.codigo, sum(m.quantidade) AS km
    FROM public.maquinas_movimento m, par
    WHERE m.competencia_id = ANY (p_competencias)
      AND m.unidade = 'KM'
      AND public.sem_acento(m.tipo) = public.sem_acento(par.subgrupo)
      AND NOT EXISTS (SELECT 1 FROM public.semirreboques s WHERE s.codigo = m.codigo)
      AND (p_coligada IS NULL OR EXISTS (SELECT 1 FROM custos x WHERE x.codigo = m.codigo))
    GROUP BY m.codigo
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
    'subgrupo', (SELECT subgrupo FROM par),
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
      SELECT coalesce(json_agg(json_build_object('codigo', k.codigo, 'km', k.km, 'custo_reboque', k.km * x.taxa) ORDER BY k.codigo), '[]'::json)
      FROM cavalos k
    )
  )
  FROM taxa x;
$$;
REVOKE ALL ON FUNCTION public.ler_rateio_reboque(uuid[], text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ler_rateio_reboque(uuid[], text) TO anon, authenticated, service_role;