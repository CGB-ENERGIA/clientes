-- Material aplicado na obra, registrado pelos apps de campo (equipe 1 e Equipe 2).
-- Cada equipe tem a sua lista por nota; salvar de novo substitui a lista daquela equipe.
-- Executar no SQL Editor do Supabase. Pode ser executado mais de uma vez.

CREATE TABLE IF NOT EXISTS public.materiais_nota (
  nota          text        NOT NULL,
  etapa         text        NOT NULL CHECK (etapa IN ('equipe1', 'equipe2')),
  equipe        text,
  itens         jsonb       NOT NULL DEFAULT '[]'::jsonb,   -- [{ "material": "CABO 4PLEX", "quantidade": 100 }]
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (nota, etapa)
);

-- Acesso só pelas funções abaixo
ALTER TABLE public.materiais_nota ENABLE ROW LEVEL SECURITY;

-- Lista das duas equipes para uma nota
CREATE OR REPLACE FUNCTION public.materiais_carregar(p_nota text)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_object_agg(m.etapa, jsonb_build_object(
           'equipe', m.equipe,
           'itens', m.itens,
           'atualizado_em', m.atualizado_em)), '{}'::jsonb)
  FROM public.materiais_nota m
  WHERE m.nota = p_nota
$$;

-- Salva (substitui) a lista de uma equipe. Itens sem nome ou com quantidade zero/negativa são descartados.
CREATE OR REPLACE FUNCTION public.materiais_salvar(p_nota text, p_etapa text, p_equipe text, p_itens jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_itens jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.notas_servico WHERE nota = p_nota AND ativo) THEN
    RAISE EXCEPTION 'NOTA_NAO_ENCONTRADA';
  END IF;
  IF p_etapa NOT IN ('equipe1', 'equipe2') THEN RAISE EXCEPTION 'ETAPA_INVALIDA'; END IF;
  IF jsonb_typeof(p_itens) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'ITENS_INVALIDOS'; END IF;
  IF jsonb_array_length(p_itens) > 200 THEN RAISE EXCEPTION 'ITENS_DEMAIS'; END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'material', upper(trim(i->>'material')),
           'quantidade', replace(i->>'quantidade', ',', '.')::numeric) ORDER BY ord), '[]'::jsonb)
    INTO v_itens
  FROM jsonb_array_elements(p_itens) WITH ORDINALITY AS t(i, ord)
  WHERE coalesce(trim(i->>'material'), '') <> ''
    AND CASE WHEN (i->>'quantidade') ~ '^[0-9]+([.,][0-9]+)?$'
             THEN replace(i->>'quantidade', ',', '.')::numeric > 0
             ELSE false END;

  INSERT INTO public.materiais_nota (nota, etapa, equipe, itens, atualizado_em)
  VALUES (p_nota, p_etapa, nullif(trim(p_equipe), ''), v_itens, now())
  ON CONFLICT (nota, etapa) DO UPDATE
    SET equipe = excluded.equipe, itens = excluded.itens, atualizado_em = now();

  RETURN jsonb_build_object('ok', true, 'itens', jsonb_array_length(v_itens));
END $$;

GRANT EXECUTE ON FUNCTION public.materiais_carregar(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.materiais_salvar(text, text, text, jsonb) TO anon, authenticated;
