CREATE TABLE public.competencias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ano int NOT NULL,
  mes int NOT NULL CHECK (mes BETWEEN 1 AND 12),
  importado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ano, mes)
);

CREATE TABLE public.custos_lancamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competencia_id uuid NOT NULL REFERENCES public.competencias(id) ON DELETE CASCADE,
  codigo text,
  nomecusto text,
  coligada text,
  grupo_contabil text,
  conta_contabil text,
  descricao_contabil text NOT NULL DEFAULT '',
  nomeproduto text,
  complemento text,
  codund text,
  quantidade numeric NOT NULL DEFAULT 0,
  valor_unitario numeric NOT NULL DEFAULT 0,
  saldo numeric NOT NULL DEFAULT 0,
  historico text,
  data date,
  idpartida text,
  documento text,
  codtmv text,
  excluir_calculo boolean NOT NULL DEFAULT false
);
CREATE INDEX custos_comp_codigo_idx ON public.custos_lancamentos (competencia_id, codigo);
CREATE INDEX custos_comp_descricao_idx ON public.custos_lancamentos (competencia_id, descricao_contabil);

CREATE TABLE public.maquinas_movimento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competencia_id uuid NOT NULL REFERENCES public.competencias(id) ON DELETE CASCADE,
  codigo text NOT NULL,
  codigo_original text NOT NULL,
  maquina text,
  tipo text,
  unidade text NOT NULL CHECK (unidade IN ('HORA','KM')),
  quantidade numeric NOT NULL DEFAULT 0
);
CREATE INDEX maquinas_comp_codigo_idx ON public.maquinas_movimento (competencia_id, codigo);

CREATE TABLE public.mapa_unidades (
  tipo text PRIMARY KEY,
  unidade text NOT NULL CHECK (unidade IN ('HORA','KM'))
);

CREATE TABLE public.vinculo_manual (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo_custo text NOT NULL UNIQUE,
  codigo_km text NOT NULL,
  observacao text
);

CREATE TABLE public.visoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  padrao boolean NOT NULL DEFAULT false,
  criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.visao_colunas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visao_id uuid NOT NULL REFERENCES public.visoes(id) ON DELETE CASCADE,
  ordem int NOT NULL DEFAULT 0,
  nome_coluna text NOT NULL
);
CREATE INDEX visao_colunas_visao_idx ON public.visao_colunas (visao_id, ordem);

CREATE TABLE public.visao_coluna_itens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visao_coluna_id uuid NOT NULL REFERENCES public.visao_colunas(id) ON DELETE CASCADE,
  descricao_contabil text NOT NULL
);
CREATE INDEX visao_coluna_itens_coluna_idx ON public.visao_coluna_itens (visao_coluna_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.competencias, public.custos_lancamentos, public.maquinas_movimento, public.mapa_unidades, public.vinculo_manual, public.visoes, public.visao_colunas, public.visao_coluna_itens TO authenticated;
GRANT ALL ON public.competencias, public.custos_lancamentos, public.maquinas_movimento, public.mapa_unidades, public.vinculo_manual, public.visoes, public.visao_colunas, public.visao_coluna_itens TO service_role;

ALTER TABLE public.competencias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custos_lancamentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.maquinas_movimento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mapa_unidades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vinculo_manual ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visao_colunas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visao_coluna_itens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuarios autenticados" ON public.competencias FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Usuarios autenticados" ON public.custos_lancamentos FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Usuarios autenticados" ON public.maquinas_movimento FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Usuarios autenticados" ON public.mapa_unidades FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Usuarios autenticados" ON public.vinculo_manual FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Usuarios autenticados" ON public.visoes FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Usuarios autenticados" ON public.visao_colunas FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Usuarios autenticados" ON public.visao_coluna_itens FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE VIEW public.v_custos_agregados WITH (security_invoker = true) AS
SELECT competencia_id, codigo, coligada, descricao_contabil, excluir_calculo,
       SUM(saldo) AS valor,
       SUM(CASE WHEN descricao_contabil = 'COMBUSTIVEIS E LUBRIFICANTES' AND codund = 'L' THEN quantidade ELSE 0 END) AS litros,
       COUNT(*)::int AS linhas
FROM public.custos_lancamentos
GROUP BY competencia_id, codigo, coligada, descricao_contabil, excluir_calculo;

CREATE VIEW public.v_custos_por_maquina WITH (security_invoker = true) AS
SELECT competencia_id, codigo, coligada, MAX(nomecusto) AS nomecusto,
       SUM(saldo) AS valor,
       SUM(CASE WHEN descricao_contabil = 'COMBUSTIVEIS E LUBRIFICANTES' AND codund = 'L' THEN quantidade ELSE 0 END) AS litros,
       COUNT(*)::int AS linhas
FROM public.custos_lancamentos
WHERE codigo IS NOT NULL AND NOT excluir_calculo
GROUP BY competencia_id, codigo, coligada;

CREATE VIEW public.v_rateios WITH (security_invoker = true) AS
SELECT competencia_id, nomecusto, coligada, SUM(saldo) AS valor, COUNT(*)::int AS linhas
FROM public.custos_lancamentos
WHERE codigo IS NULL AND NOT excluir_calculo
GROUP BY competencia_id, nomecusto, coligada;

CREATE VIEW public.v_descricoes WITH (security_invoker = true) AS
SELECT DISTINCT descricao_contabil FROM public.custos_lancamentos WHERE NOT excluir_calculo;

GRANT SELECT ON public.v_custos_agregados, public.v_custos_por_maquina, public.v_rateios, public.v_descricoes TO authenticated, service_role;

CREATE FUNCTION public.salvar_visao(p_id uuid, p_nome text, p_colunas jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  v_id uuid := p_id;
  v_col jsonb;
  v_col_id uuid;
  v_ordem int := 0;
BEGIN
  IF v_id IS NULL THEN
    INSERT INTO visoes (nome) VALUES (p_nome) RETURNING id INTO v_id;
  ELSE
    UPDATE visoes SET nome = p_nome WHERE id = v_id;
    DELETE FROM visao_colunas WHERE visao_id = v_id;
  END IF;
  FOR v_col IN SELECT * FROM jsonb_array_elements(p_colunas) LOOP
    v_ordem := v_ordem + 1;
    INSERT INTO visao_colunas (visao_id, ordem, nome_coluna)
      VALUES (v_id, v_ordem, v_col->>'nome') RETURNING id INTO v_col_id;
    INSERT INTO visao_coluna_itens (visao_coluna_id, descricao_contabil)
      SELECT v_col_id, jsonb_array_elements_text(v_col->'itens');
  END LOOP;
  RETURN v_id;
END $$;

CREATE FUNCTION public.definir_visao_padrao(p_id uuid)
RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path = public AS $$
  UPDATE visoes SET padrao = (id = p_id) WHERE padrao OR id = p_id;
$$;

REVOKE EXECUTE ON FUNCTION public.salvar_visao(uuid, text, jsonb) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.definir_visao_padrao(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.salvar_visao(uuid, text, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.definir_visao_padrao(uuid) TO authenticated, service_role;

INSERT INTO public.mapa_unidades (tipo, unidade) VALUES
  ('Trator','HORA'),('Pá carregadeira','HORA'),('Pulverizador','HORA'),('Empilhadeira','HORA'),
  ('Retroescavadeira','HORA'),('Implemento','HORA'),('Colheitadeira','HORA'),
  ('Automóvel','KM'),('Motocicleta','KM'),('Caminhonete','KM'),('Caminhão','KM'),('Ônibus','KM'),('Aluguel/Terceiros','KM');

INSERT INTO public.visoes (id, nome, padrao) VALUES ('00000000-0000-0000-0000-000000000001', 'Padrão', true);
INSERT INTO public.visao_colunas (id, visao_id, ordem, nome_coluna) VALUES
  ('00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000001',1,'Combustível'),
  ('00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000001',2,'Peças e Pneus'),
  ('00000000-0000-0000-0000-000000000013','00000000-0000-0000-0000-000000000001',3,'Depreciação');
INSERT INTO public.visao_coluna_itens (visao_coluna_id, descricao_contabil) VALUES
  ('00000000-0000-0000-0000-000000000011','COMBUSTIVEIS E LUBRIFICANTES'),
  ('00000000-0000-0000-0000-000000000012','PECAS, ACESSORIOS E MATERIAIS'),
  ('00000000-0000-0000-0000-000000000012','PNEUS E CAMARAS'),
  ('00000000-0000-0000-0000-000000000013','DEPRECIACOES');