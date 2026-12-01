<template>
  <q-page class="prog q-pa-md">
    <div class="prog-head">
      <div>
        <div class="prog-titulo">Programação semanal</div>
        <div class="prog-sub">{{ ultimaTexto }}</div>
      </div>
      <div class="prog-acoes">
        <q-btn
          v-if="dropboxUrl"
          unelevated no-caps color="primary" icon="cloud_sync" label="Sincronizar Dropbox"
          :loading="ocupado" :disable="ocupado"
          @click="sincronizarDropbox"
        />
        <q-btn v-else outline no-caps color="primary" icon="link" label="Configurar link Dropbox" @click="abrirConfig" />
        <q-btn
          outline no-caps color="primary" icon="upload_file" label="Importar planilha"
          :loading="ocupado" :disable="ocupado"
          @click="fileRef.click()"
        />
        <input ref="fileRef" type="file" accept=".xlsx,.xlsm" hidden @change="onArquivo" />
      </div>
    </div>

    <q-banner v-if="precisaAtualizar" rounded class="prog-alerta q-my-md">
      <template #avatar><q-icon name="update" color="orange-9" /></template>
      {{ ultimaImportacao ? 'A programação ainda não foi atualizada hoje.' : 'Nenhuma programação importada ainda.' }}
      Sincronize o Dropbox ou importe a planilha do dia.
    </q-banner>

    <q-tabs v-model="secao" dense no-caps active-color="primary" indicator-color="primary" align="left" class="q-mt-md prog-secoes">
      <q-tab name="painel" icon="insights" label="Painel" />
      <q-tab name="conferencia" icon="fact_check" label="Conferência" />
      <q-tab name="completa" icon="list_alt" label="Programação completa" />
      <q-tab name="implantacao" icon="engineering" label="Implantação" />
    </q-tabs>

    <div v-if="secao === 'painel'" class="prog-painel q-mt-md">
      <div class="prog-painel-topo">
        <q-btn unelevated no-caps color="primary" icon="map" label="Mapa da programação" @click="mapaAberto = true" />
        <span class="prog-muted">{{ gruposMapa.length }} notas no mapa · {{ semCoordMapa }} obras sem ponto no mapa</span>
      </div>
      <div class="prog-kpis">
        <div class="prog-kpi prog-kpi--destaque">
          <div class="prog-kpi-n">{{ kpis.progresso }}%</div>
          <div class="prog-kpi-l">concluído · {{ kpis.concluidas }} de {{ kpis.total }}
            <ProgInfo titulo="Progresso" texto="Obras concluídas dividido pelo total de obras ativas. Canceladas não entram na conta." />
          </div>
          <div class="prog-barra-fundo"><i :style="{ width: kpis.progresso + '%' }" /></div>
        </div>
        <div class="prog-kpi prog-kpi--parada">
          <div class="prog-kpi-n">{{ kpis.paradas }}</div>
          <div class="prog-kpi-l">obras paradas
            <ProgInfo titulo="Obra parada" texto='O registro mais recente da obra é "Andamento", sem visita programada depois. Os dias são contados desde esse registro.' />
          </div>
        </div>
        <div class="prog-kpi prog-kpi--atraso">
          <div class="prog-kpi-n">{{ atrasadas.length }}</div>
          <div class="prog-kpi-l">visitas com data vencida
            <ProgInfo titulo="Visita vencida" texto="Visita programada com data anterior a hoje, que ainda não foi executada." />
          </div>
        </div>
        <div class="prog-kpi">
          <div class="prog-kpi-n">{{ proximas.length }}</div>
          <div class="prog-kpi-l">previstas nos próximos 7 dias
            <ProgInfo titulo="Próximos 7 dias" texto="Visitas programadas entre hoje e os próximos 7 dias." />
          </div>
        </div>
        <div class="prog-kpi">
          <div class="prog-kpi-n">{{ kpis.andamento }}</div>
          <div class="prog-kpi-l">em andamento
            <ProgInfo titulo="Em andamento" texto="Obras com status Andamento na programação. Inclui obras com parte concluída e visita nova agendada." :itens="GLOSSARIO_PROG" />
          </div>
        </div>
      </div>

      <div class="prog-card q-mt-md">
        <div class="prog-sec-titulo"><q-icon name="lightbulb" size="18px" /> Oportunidades</div>
        <div v-if="!oportunidades.length" class="prog-muted">Nenhuma ação pendente na programação.</div>
        <div v-for="(o, i) in oportunidades" :key="i" class="prog-insight" :class="`prog-insight--${o.tipo}`">
          <q-icon :name="o.icone" size="20px" />
          <div>
            <div class="prog-insight-titulo">{{ o.titulo }}</div>
            <div class="prog-insight-texto">{{ o.texto }}</div>
          </div>
        </div>
      </div>

      <div class="prog-duas q-mt-md">
        <div class="prog-card">
          <div class="prog-sec-titulo"><q-icon name="pause_circle" size="18px" /> Obras paradas
            <small>último registro é "Andamento"</small>
            <ProgInfo titulo="Obras paradas" texto="Obras cujo registro mais recente é Andamento, sem visita programada depois. Os dias são contados desde esse registro." />
          </div>
          <q-table
            flat dense
            :rows="paradas"
            :columns="colParadas"
            row-key="sap"
            :pagination="{ rowsPerPage: 8, sortBy: 'dias', descending: true }"
            no-data-label="Nenhuma obra parada"
          >
            <template #body-cell-dias="props">
              <q-td :props="props">
                <span class="prog-dias" :class="{ 'prog-dias--alerta': props.row.dias > 15 }">
                  {{ props.row.dias === null ? '—' : props.row.dias + ' d' }}
                </span>
              </q-td>
            </template>
          </q-table>
        </div>

        <div class="prog-card">
          <div class="prog-sec-titulo"><q-icon name="groups" size="18px" /> Por equipe
            <ProgInfo titulo="Por equipe" :itens="[['Obras', 'total de obras ativas da equipe.'], ['Concluídas', 'obras com status Concluída na programação.'], ['Paradas', 'obras paradas pela regra do painel.'], ['Progresso', 'concluídas sobre o total.']]" />
          </div>
          <q-markup-table flat dense separator="horizontal" class="prog-eq">
            <thead>
              <tr><th>Equipe</th><th>Obras</th><th>Concluídas</th><th>Paradas</th><th>Progresso</th></tr>
            </thead>
            <tbody>
              <tr v-for="e in porEquipe" :key="e.equipe">
                <td>{{ e.equipe }}</td>
                <td>{{ e.total }}</td>
                <td>{{ e.concluidas }}</td>
                <td>{{ e.paradas }}</td>
                <td>
                  <div class="prog-mini"><i :style="{ width: e.progresso + '%' }" /><span>{{ e.progresso }}%</span></div>
                </td>
              </tr>
            </tbody>
          </q-markup-table>
        </div>
      </div>

      <div class="prog-duas q-mt-md">
        <div class="prog-card">
          <div class="prog-sec-titulo"><q-icon name="event" size="18px" /> Visitas vencidas e próximas
            <ProgInfo titulo="Visitas vencidas e próximas" texto="Visitas programadas com data passada (em atraso) e as previstas para hoje ou para os próximos 7 dias." />
          </div>
          <q-table
            flat dense
            :rows="[...atrasadas, ...proximas]"
            :columns="colAgenda"
            row-key="sap"
            :pagination="{ rowsPerPage: 8 }"
            no-data-label="Nenhuma visita vencida ou nos próximos 7 dias"
          >
            <template #body-cell-situacao="props">
              <q-td :props="props" class="text-right">
                <span :class="props.row.dias > 0 ? 'prog-dias prog-dias--alerta' : 'prog-dias'">
                  {{ props.row.dias > 0 ? `${props.row.dias} d em atraso` : (props.row.dias === 0 ? 'hoje' : `em ${-props.row.dias} d`) }}
                </span>
              </q-td>
            </template>
          </q-table>
        </div>

        <div class="prog-card">
          <div class="prog-sec-titulo"><q-icon name="show_chart" size="18px" /> Ritmo entre importações
            <ProgInfo titulo="Ritmo" texto="Uma linha por dia, usando a última importação do dia. O número colorido é a variação de concluídas em relação à importação anterior." />
          </div>
          <div v-if="!ritmo.length" class="prog-muted">
            Sem histórico ainda. O ritmo aparece quando houver importações em dias diferentes.
          </div>
          <div v-for="r in ritmo.slice(0, 10)" :key="r.data_ref" class="prog-ritmo">
            <span class="prog-ritmo-dia">{{ formatarData(r.data_ref) }}</span>
            <b>{{ r.concluidas }}</b><span class="prog-muted"> concluídas</span>
            <span class="prog-delta" :class="{ 'prog-delta--pos': r.delta > 0, 'prog-delta--neg': r.delta < 0 }">
              {{ r.delta > 0 ? '+' : '' }}{{ r.delta }}
            </span>
            <span class="prog-muted">· {{ r.paradas }} paradas</span>
          </div>
        </div>
      </div>
    </div>

    <template v-if="secao === 'conferencia'">
    <div class="prog-tiles">
      <div v-for="t in tiles" :key="t.key" class="prog-tile" :class="`prog-tile--${t.key}`">
        <div class="prog-tile-n">{{ t.n }}</div>
        <div class="prog-tile-l">{{ t.label }} <ProgInfo :titulo="t.label" :texto="t.info" /></div>
      </div>
    </div>

    <div class="prog-barra q-mt-lg">
      <q-tabs v-model="aba" dense no-caps active-color="primary" indicator-color="primary" align="left" class="prog-abas">
        <q-tab name="aplicar" :label="`Atualizar (${contagem.aplicar})`" />
        <q-tab name="conferir" :label="`Conferir (${contagem.conferir})`" />
        <q-tab name="sem_correspondencia" :label="`Sem correspondência (${contagem.sem_correspondencia})`" />
      </q-tabs>
      <q-space />
      <q-input v-model="busca" dense outlined clearable placeholder="Buscar nota, município ou equipe" class="prog-busca">
        <template #prepend><q-icon name="search" /></template>
      </q-input>
      <q-btn
        v-if="aba === 'aplicar' && contagem.aplicar"
        unelevated no-caps color="positive" icon="done_all" :label="`Aplicar ${contagem.aplicar}`"
        class="q-ml-sm"
        @click="confirmarAplicarTodas"
      />
    </div>

    <q-table
      flat bordered
      :rows="linhasAba"
      :columns="colunas"
      row-key="sap"
      :pagination="{ rowsPerPage: 25, sortBy: 'sap' }"
      no-data-label="Nada nesta lista"
      class="prog-tabela q-mt-sm"
    >
      <template #header-cell-prog="props">
        <q-th :props="props">
          {{ props.col.label }} <ProgInfo titulo="Status da programação" :itens="GLOSSARIO_PROG" />
        </q-th>
      </template>
      <template #header-cell-sis="props">
        <q-th :props="props">
          {{ props.col.label }} <ProgInfo titulo="Status do sistema" :itens="GLOSSARIO_SIS" />
        </q-th>
      </template>
      <template #body-cell-prog="props">
        <q-td :props="props">
          <span class="prog-chip" :class="`prog-chip--${props.row.status_programacao.toLowerCase()}`">
            {{ ROTULO_PROGRAMACAO[props.row.status_programacao] }}
          </span>
          <div v-if="props.row.data_programada" class="prog-data">{{ formatarData(props.row.data_programada) }}</div>
          <q-tooltip v-if="props.row.motivo || props.row.observacao" anchor="top middle" self="bottom middle">
            {{ [props.row.motivo, props.row.observacao].filter(Boolean).join(' · ') }}
          </q-tooltip>
        </q-td>
      </template>
      <template #body-cell-sis="props">
        <q-td :props="props">
          <template v-if="props.row.qtd > 1">
            <div class="prog-aviso">{{ props.row.qtd }} notas com este SAP · conferir</div>
            <div v-for="n in props.row.notas_sistema" :key="n.nota" class="prog-sis-linha">
              {{ n.nota }} · PEP {{ n.pep }} · {{ ROTULO_SISTEMA[n.status] }}
            </div>
          </template>
          <template v-else>
            <span v-if="props.row.status_sistema" class="prog-sis">{{ ROTULO_SISTEMA[props.row.status_sistema] }}</span>
            <span v-else class="prog-muted">—</span>
          </template>
        </q-td>
      </template>
      <template #body-cell-acao="props">
        <q-td :props="props" class="text-right">
          <q-btn
            v-if="props.row.acao === 'aplicar'"
            unelevated dense no-caps color="positive" label="Atualizar"
            :disable="aplicando === props.row.sap"
            :loading="aplicando === props.row.sap"
            @click="aplicarUma(props.row)"
          />
          <span v-else-if="props.row.acao === 'conferir'" class="prog-muted">
            {{ props.row.qtd > 1 ? 'Conferir ligações' : 'Conferir: situações diferentes' }}
          </span>
          <span v-else-if="props.row.acao === 'sem_correspondencia'" class="prog-muted">Não existe no sistema</span>
        </q-td>
      </template>
    </q-table>
    </template>

    <template v-if="secao === 'completa'">
      <div class="prog-barra q-mt-md">
        <q-input v-model="buscaCompleta" dense outlined clearable placeholder="Buscar nota, município ou equipe" class="prog-busca">
          <template #prepend><q-icon name="search" /></template>
        </q-input>
        <q-select v-model="equipeCompleta" dense outlined clearable emit-value map-options :options="equipesOpcoes" label="Equipe" class="prog-filtro" />
        <q-select v-model="statusCompleta" dense outlined clearable emit-value map-options :options="statusOpcoes" label="Programação" class="prog-filtro" />
        <q-input v-model="dataInicioCompleta" dense outlined clearable type="date" label="Data de" stack-label class="prog-filtro" />
        <q-input v-model="dataFimCompleta" dense outlined clearable type="date" label="Data até" stack-label class="prog-filtro" />
      </div>
      <div class="prog-muted q-mt-sm">{{ linhasTabela.length }} de {{ linhas.length }} notas</div>

      <div class="prog-rolagem-dica q-mt-sm">
        <span><q-icon name="swipe" size="16px" /> Role para os lados para ver todas as colunas</span>
        <q-space />
        <q-btn flat dense round icon="chevron_left" aria-label="Rolar para a esquerda" @click="rolarTabelaCompleta(-400)" />
        <q-btn flat dense round icon="chevron_right" aria-label="Rolar para a direita" @click="rolarTabelaCompleta(400)" />
      </div>
      <q-table
        ref="tabelaCompleta"
        flat bordered
        :rows="linhasTabela"
        :columns="colCompletas"
        :visible-columns="colunasVisiveis"
        :dense="$q.screen.lt.md"
        row-key="sap"
        :pagination="{ rowsPerPage: 50, sortBy: 'data' }"
        no-data-label="Nenhuma nota com esses filtros"
        class="prog-tabela q-mt-sm"
      >
        <template #body-cell-acao="props">
          <q-td :props="props">
            <q-btn
              v-if="!props.row.postes_campo"
              outline dense no-caps color="primary" icon="edit_note" label="Apontar postes"
              @click="abrirApontar(props.row)"
            />
            <span v-else class="prog-muted">No app de campo</span>
          </q-td>
        </template>
        <template #top-row>
          <q-tr class="prog-filtros-colunas">
            <q-td v-for="c in colunasTabela" :key="c.name">
              <q-input v-if="c.name !== 'acao'" v-model="filtrosColunas[c.name]" dense outlined clearable placeholder="Filtrar" class="prog-filtro-coluna" />
            </q-td>
          </q-tr>
        </template>
        <template #body-cell-prog="props">
          <q-td :props="props">
            <span class="prog-chip" :class="`prog-chip--${props.row.status_programacao.toLowerCase()}`">
              {{ ROTULO_PROGRAMACAO[props.row.status_programacao] }}
            </span>
            <q-tooltip v-if="props.row.motivo || props.row.observacao" anchor="top middle" self="bottom middle">
              {{ [props.row.motivo, props.row.observacao].filter(Boolean).join(' · ') }}
            </q-tooltip>
          </q-td>
        </template>
        <template #body-cell-notaSap="props">
          <q-td :props="props">
            <div v-for="n in props.row.notas_sistema" :key="n.nota" class="prog-sis-linha">{{ n.nota }}</div>
            <span v-if="!props.row.notas_sistema?.length" class="prog-muted">—</span>
          </q-td>
        </template>
        <template #body-cell-sis="props">
          <q-td :props="props">
            <span v-if="props.row.status_sistema" class="prog-sis">{{ ROTULO_SISTEMA[props.row.status_sistema] }}</span>
            <span v-else class="prog-muted">—</span>
            <div v-if="props.row.qtd > 1" class="prog-aviso">{{ props.row.qtd }} notas com este SAP</div>
          </q-td>
        </template>
      </q-table>
    </template>

    <template v-if="secao === 'implantacao'">
      <div class="prog-barra q-mt-md">
        <q-btn outline no-caps color="primary" label="Hoje" @click="periodoRapido('hoje')" />
        <q-btn outline no-caps color="primary" label="Ontem" @click="periodoRapido('ontem')" />
        <q-btn outline no-caps color="primary" label="Últimos 7 dias" @click="periodoRapido('7dias')" />
        <q-input v-model="implInicio" dense outlined type="date" label="De" stack-label class="prog-filtro" />
        <q-input v-model="implFim" dense outlined type="date" label="Até" stack-label class="prog-filtro" />
        <q-btn
          unelevated no-caps color="positive" icon="share" label="Imagem para WhatsApp"
          :disable="!implDados || imagemGerando"
          :loading="imagemGerando"
          @click="compartilharImagemImplantacao"
        />
      </div>

      <div v-if="implProgramado.lista.length" class="prog-card q-mt-md">
        <div class="prog-sec-titulo">
          <q-icon name="event_note" size="18px" /> Programado na planilha
          <small>previsão da programação, não é produção registrada no app</small>
        </div>
        <template v-if="implProgramado.lista.length">
          <div class="prog-muted q-mb-sm">
            {{ implProgramado.obras }} {{ implProgramado.obras === 1 ? 'obra' : 'obras' }} ·
            {{ implProgramado.postes }} postes previstos ·
            {{ implProgramado.apontados }} apontados
          </div>
          <q-table
            flat dense bordered
            :rows="implProgramado.lista"
            :columns="colProgramado"
            row-key="key"
            :pagination="{ rowsPerPage: 50, sortBy: 'data', descending: true }"
            class="prog-tabela"
          >
            <template #body-cell-acao="props">
              <q-td :props="props">
                <q-btn
                  v-if="!props.row.postes_campo"
                  outline dense no-caps color="primary" icon="edit_note" label="Apontar"
                  @click="abrirApontar(props.row)"
                />
                <span v-else class="prog-muted">No app de campo</span>
              </q-td>
            </template>
          </q-table>
        </template>
      </div>

      <div class="prog-kpis q-mt-md">
        <div class="prog-kpi prog-kpi--destaque">
          <div class="prog-kpi-n">{{ implDados?.total_postes ?? 0 }}</div>
          <div class="prog-kpi-l">postes no período</div>
        </div>
        <div class="prog-kpi">
          <div class="prog-kpi-n">{{ implDados?.total_clientes ?? 0 }}</div>
          <div class="prog-kpi-l">clientes atendidos</div>
        </div>
        <div class="prog-kpi">
          <div class="prog-kpi-n">{{ implLinhas.length }}</div>
          <div class="prog-kpi-l">dias com produção</div>
        </div>
      </div>

      <div class="prog-card q-mt-md">
        <div class="prog-sec-titulo">
          <q-icon name="warning" color="orange-9" size="18px" /> PG incorreto
          <small>número com menos de 8 dígitos</small>
        </div>
        <div v-if="!implPgIncorretos.length" class="prog-muted">Nenhum PG incorreto neste período.</div>
        <template v-else>
          <div class="prog-aviso q-mb-sm">
            {{ implPgIncorretos.length }} {{ implPgIncorretos.length === 1 ? 'poste precisa' : 'postes precisam' }} de correção. Clique em Editar para ver a foto e corrigir o número.
          </div>
          <q-table
            flat dense bordered
            :rows="implPgIncorretos"
            :columns="colPgIncorreto"
            row-key="key"
            :pagination="{ rowsPerPage: 20, sortBy: 'data', descending: true }"
            class="prog-tabela"
          >
            <template #body-cell-acao="props">
              <q-td :props="props">
                <q-btn unelevated dense no-caps color="primary" icon="edit" label="Editar" @click="abrirEdicaoPg(props.row)" />
              </q-td>
            </template>
          </q-table>
        </template>
      </div>

      <div v-if="implPorEquipe.length" class="prog-card q-mt-md">
        <div class="prog-sec-titulo"><q-icon name="groups" size="18px" /> Postes por equipe no período</div>
        <div v-for="e in implPorEquipe" :key="e.equipe" class="impl-eq-linha">
          <div class="impl-eq-topo">
            <b>{{ e.equipe }}</b>
            <span>
              {{ e.postes }} {{ e.postes === 1 ? 'poste' : 'postes' }}
              <template v-if="e.clientes">· {{ e.clientes }} {{ e.clientes === 1 ? 'cliente' : 'clientes' }}</template>
            </span>
          </div>
          <div class="impl-eq-barra"><i :style="{ width: (e.postes / Math.max(1, implPorEquipe[0]?.postes || 0) * 100) + '%' }" /></div>
        </div>
      </div>

      <q-table
        flat bordered
        :rows="implLinhas"
        :columns="colImplantacao"
        row-key="data"
        :loading="implCarregando"
        :pagination="{ rowsPerPage: 31, sortBy: 'data', descending: true }"
        no-data-label="Nenhum poste ou cliente registrado neste período"
        class="prog-tabela q-mt-md"
      >
        <template #body-cell-equipes="props">
          <q-td :props="props">
            <div v-for="e in props.row.equipes" :key="e.equipe" class="impl-eq-celula">
              {{ e.equipe }}:
              <b>{{ e.postes }}</b> {{ e.postes === 1 ? 'poste' : 'postes' }}
              <template v-if="e.clientes">· <b>{{ e.clientes }}</b> {{ e.clientes === 1 ? 'cliente' : 'clientes' }}</template>
            </div>
            <span v-if="!props.row.equipes?.length" class="prog-muted">—</span>
          </q-td>
        </template>
      </q-table>

      <div class="prog-barra q-mt-lg">
        <div class="prog-sec-titulo"><q-icon name="electric_bolt" size="18px" /> Postes instalados no período</div>
        <q-space />
        <q-input v-model="implBusca" dense outlined clearable placeholder="Buscar nota, PEP ou poste" class="prog-busca">
          <template #prepend><q-icon name="search" /></template>
        </q-input>
      </div>
      <q-table
        flat bordered
        :rows="implPostes"
        :columns="colPostes"
        row-key="key"
        :filter="implBusca"
        :pagination="{ rowsPerPage: 50, sortBy: 'data', descending: true }"
        no-data-label="Nenhum poste neste período"
        class="prog-tabela q-mt-sm"
      />

      <div class="prog-barra q-mt-lg">
        <div class="prog-sec-titulo">
          <q-icon name="history" size="18px" /> Postes antigos
          <small>não contam como implantados; a evidência fica guardada</small>
        </div>
      </div>
      <div v-if="!implAntigos.length" class="prog-muted q-mt-sm">Nenhum poste antigo neste período.</div>
      <q-table
        v-else
        flat bordered
        :rows="implAntigos"
        :columns="colAntigos"
        row-key="key"
        :pagination="{ rowsPerPage: 50, sortBy: 'data', descending: true }"
        class="prog-tabela q-mt-sm"
      >
        <template #body-cell-foto="props">
          <q-td :props="props">
            <a v-if="props.row.foto" href="#" @click.prevent="fotoAmpliada = props.row.foto">Ver foto</a>
            <span v-else class="prog-muted">—</span>
          </q-td>
        </template>
        <template #body-cell-acao="props">
          <q-td :props="props">
            <q-btn flat dense no-caps color="primary" label="Voltar a contar" @click="voltarAContar(props.row)" />
          </q-td>
        </template>
      </q-table>

      <q-dialog :model-value="!!fotoAmpliada" maximized @hide="fotoAmpliada = null">
        <q-card class="column items-center justify-center" style="background: #0b1220; position: relative">
          <img
            v-if="fotoAmpliada"
            :src="fotoAmpliada"
            alt="Foto do poste em tamanho completo"
            style="max-width: 100vw; max-height: 100vh; object-fit: contain"
          />
          <q-btn flat round icon="close" color="white" class="absolute-top-right" v-close-popup />
        </q-card>
      </q-dialog>

      <q-dialog v-model="pgDialogAberto">
        <q-card style="width: 440px; max-width: 94vw">
          <q-card-section>
            <div class="text-h6">Corrigir PG</div>
            <div class="text-caption text-grey-7">Nota {{ pgEdicao?.nota }} · PEP {{ pgEdicao?.pep }} · PG atual {{ pgEdicao?.pg }}</div>
          </q-card-section>
          <q-card-section class="q-pt-none">
            <img
              v-if="pgEdicao?.foto"
              :src="pgEdicao.foto"
              alt="Foto do poste"
              title="Clique para ampliar"
              @click="fotoAmpliada = pgEdicao.foto"
              style="width: 100%; max-height: 340px; object-fit: contain; border-radius: 12px; background: #f1f5f9; cursor: zoom-in"
            />
            <div v-else class="prog-muted">Sem foto registrada para este poste.</div>
          </q-card-section>
          <q-card-section class="q-pt-none">
            <q-input
              v-model="pgNovo"
              outlined dense
              label="Número do PG (8 dígitos)"
              mask="########"
              :rules="[v => PG_VALIDO.test(v || '') || 'Informe exatamente 8 dígitos']"
            />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn
              outline no-caps color="orange-9" icon="history" label="Poste antigo"
              :disable="pgSalvando"
              @click="marcarAntigo"
            />
            <q-space />
            <q-btn flat no-caps label="Cancelar" v-close-popup />
            <q-btn
              unelevated no-caps color="primary" label="Salvar PG"
              :disable="!pgNovoValido || pgSalvando"
              :loading="pgSalvando"
              @click="salvarPg"
            />
          </q-card-actions>
        </q-card>
      </q-dialog>
    </template>

    <q-dialog v-model="apontarDialog">
      <q-card style="width: 400px; max-width: 94vw">
        <q-card-section>
          <div class="text-h6">Apontar postes</div>
          <div class="text-caption text-grey-7">Projeto SAP {{ apontarLinha?.sap }} · {{ apontarLinha?.municipio }}</div>
        </q-card-section>
        <q-card-section class="q-pt-none">
          <div class="prog-muted q-mb-sm">Programado na planilha: <b>{{ apontarLinha?.postes ?? 0 }}</b> postes</div>
          <q-input
            v-model="apontarQtd"
            type="number"
            outlined dense
            label="Postes realmente utilizados"
            :min="0"
            :rules="[() => apontarValido || 'Informe a quantidade de postes']"
          />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancelar" v-close-popup />
          <q-btn
            unelevated no-caps color="primary" label="Salvar"
            :disable="!apontarValido || apontarSalvando"
            :loading="apontarSalvando"
            @click="salvarApontar"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <q-dialog v-model="configAberta">
      <q-card style="width: 460px; max-width: 94vw">
        <q-card-section>
          <div class="text-h6">Link da programação no Dropbox</div>
          <div class="text-caption text-grey-7">Crie um link compartilhado da planilha e cole abaixo.</div>
        </q-card-section>
        <q-card-section class="q-pt-none">
          <q-input v-model="configUrl" outlined dense label="Link da planilha" placeholder="https://www.dropbox.com/scl/fi/..." />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancelar" v-close-popup />
          <q-btn unelevated no-caps color="primary" label="Salvar" :disable="!configUrl.trim()" @click="salvarConfig" />
        </q-card-actions>
      </q-card>
    </q-dialog>
    <MapaNotas
      v-model="mapaAberto"
      esquema="programacao"
      :grupos="gruposMapa"
      :permitir-abrir="false"
    />
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useQuasar } from 'quasar'
import { supabase, fetchAll } from 'boot/supabase'
import ProgInfo from 'components/ProgInfo.vue'
import MapaNotas from 'components/MapaNotas.vue'
import { useNotasStore } from 'stores/notas'
import { useAuthStore } from 'stores/auth'
import { lerProgramacao, hashArquivo, ROTULO_PROGRAMACAO } from 'src/utils/programacao'
import { gerarImagemImplantacao } from 'src/utils/imagemImplantacao'
import { usarEstadoPersistido } from 'src/utils/estadoPersistido'

const $q = useQuasar()
const notasStore = useNotasStore()
const auth = useAuthStore()

/** nivel: 'editor' ou 'admin'. Avisa e devolve false quando o perfil não permite. */
function exigir (nivel) {
  if (auth.pode(nivel)) return true
  $q.notify({ type: 'warning', message: 'Seu perfil não permite esta ação.', position: 'top', timeout: 2500 })
  return false
}

const CONFIG_KEY = 'dropbox_programacao_url'
const NOME_ARQUIVO = 'PROGRAMAÇÃO SEMANAL EQUIPE PLA.xlsx'
const ROTULO_SISTEMA = {
  pendente: 'Não Iniciado',
  em_andamento: 'Andamento',
  aguardando_etapa2: 'Aguardando Etapa 2',
  baixar_medidor: 'Auditar',
  concluido: 'Concluído',
  expurgo: 'Expurgo',
  sem_acesso: 'Sem Acesso'
}

const linhas = ref([])
const tendencia = ref([])
const secao = ref('painel')
const ultimaImportacao = ref(null)
const dropboxUrl = ref('')
const ocupado = ref(false)
const aplicando = ref(null)
const aba = ref('aplicar')
const busca = ref('')
const fileRef = ref(null)
const configAberta = ref(false)
const configUrl = ref('')

const colunas = [
  { name: 'sap', label: 'Nota SAP', field: 'sap', align: 'left', sortable: true },
  { name: 'municipio', label: 'Município', field: 'municipio', align: 'left', sortable: true },
  { name: 'equipe', label: 'Equipe', field: 'equipe', align: 'left', sortable: true },
  { name: 'prog', label: 'Programação', field: 'status_programacao', align: 'left', sortable: true },
  { name: 'sis', label: 'Sistema', field: 'status_sistema', align: 'left' },
  { name: 'acao', label: '', field: 'acao', align: 'right' }
]

const buscaCompleta = ref('')
const equipeCompleta = ref(null)
const statusCompleta = ref(null)
const linhasTabela = computed(() => {
  const ativos = Object.entries(filtrosColunas.value).filter(([col, v]) =>
    colunasVisiveis.value.includes(col) && String(v ?? '').trim())
  if (!ativos.length) return linhasCompletas.value
  return linhasCompletas.value.filter(l => ativos.every(([col, v]) =>
    String(TEXTO_COLUNA[col](l) ?? '').toLowerCase().includes(String(v).trim().toLowerCase())))
})
const dataInicioCompleta = ref(null)
const dataFimCompleta = ref(null)

const equipesOpcoes = computed(() => [...new Set(linhas.value.map(l => l.equipe).filter(Boolean))]
  .sort()
  .map(e => ({ label: e, value: e })))
const statusOpcoes = Object.entries(ROTULO_PROGRAMACAO).map(([value, label]) => ({ label, value }))

const linhasCompletas = computed(() => {
  const q = (buscaCompleta.value ?? '').trim().toLowerCase()
  return linhas.value.filter(l =>
    (!equipeCompleta.value || l.equipe === equipeCompleta.value) &&
    (!statusCompleta.value || l.status_programacao === statusCompleta.value) &&
    (!dataInicioCompleta.value || (l.data_programada && l.data_programada >= dataInicioCompleta.value)) &&
    (!dataFimCompleta.value || (l.data_programada && l.data_programada <= dataFimCompleta.value)) &&
    (!q || [l.sap, l.pep, l.municipio, l.equipe, l.supervisor, ...(l.notas_sistema ?? []).map(n => n.nota)].some(v => String(v ?? '').toLowerCase().includes(q)))
  )
})

// Apontar postes: obras sem registro no app de campo, com a quantidade realmente utilizada
const apontarDialog = ref(false)
const apontarLinha = ref(null)
const apontarQtd = ref(null)
const apontarSalvando = ref(false)
const apontarValido = computed(() => {
  const n = Number(apontarQtd.value)
  return apontarQtd.value !== null && apontarQtd.value !== '' && Number.isInteger(n) && n >= 0
})

function abrirApontar (l) {
  if (!exigir('editor')) return
  apontarLinha.value = l
  apontarQtd.value = l.postes_apontados ?? null
  apontarDialog.value = true
}

async function salvarApontar () {
  if (!apontarValido.value || !apontarLinha.value) return
  apontarSalvando.value = true
  const { error } = await supabase.rpc('programacao_apontar_postes', {
    p_sap: apontarLinha.value.sap, p_qtd: Number(apontarQtd.value)
  })
  apontarSalvando.value = false
  if (error) {
    $q.notify({ type: 'negative', message: 'Não foi possível salvar: ' + error.message, position: 'top', timeout: 5000 })
    return
  }
  $q.notify({ type: 'positive', message: 'Postes apontados', position: 'top', timeout: 2500 })
  apontarDialog.value = false
  carregar()
}

// Filtro digitado em cada coluna da programação completa
const filtrosColunas = ref({})

// Rolagem horizontal da tabela completa, pelos botões da faixa acima dela
const tabelaCompleta = ref(null)
function rolarTabelaCompleta (dx) {
  const area = tabelaCompleta.value?.$el?.querySelector('.q-table__middle')
  area?.scrollBy({ left: dx, behavior: 'smooth' })
}
const TEXTO_COLUNA = {
  data: l => formatarData(l.data_programada),
  pep: l => l.pep,
  sap: l => l.sap,
  notaSap: l => (l.notas_sistema ?? []).map(n => n.nota).join(' '),
  postes: l => l.postes,
  municipio: l => l.municipio,
  equipe: l => l.equipe,
  supervisor: l => l.supervisor,
  prog: l => ROTULO_PROGRAMACAO[l.status_programacao],
  sis: l => ROTULO_SISTEMA[l.status_sistema],
  ultimo: l => formatarData(l.ultimo_evento),
  apontados: l => l.postes_apontados,
  acao: () => ''
}

const colCompletas = [
  { name: 'data', label: 'Data', field: 'data_programada', align: 'center', sortable: true, format: formatarData },
  { name: 'pep', label: 'PEP', field: 'pep', align: 'center', sortable: true },
  { name: 'sap', label: 'Projeto SAP', field: 'sap', align: 'center', sortable: true },
  { name: 'notaSap', label: 'Nota SAP', field: 'notas_sistema', align: 'center' },
  { name: 'postes', label: 'Poste', field: 'postes', align: 'center', sortable: true, format: v => v ?? '—' },
  { name: 'apontados', label: 'Apontados', field: 'postes_apontados', align: 'center', sortable: true, format: v => v ?? '—' },
  { name: 'municipio', label: 'Município', field: 'municipio', align: 'center', sortable: true },
  { name: 'equipe', label: 'Equipe', field: 'equipe', align: 'center', sortable: true },
  { name: 'supervisor', label: 'Supervisor', field: 'supervisor', align: 'center', sortable: true },
  { name: 'prog', label: 'Programação', field: 'status_programacao', align: 'center', sortable: true },
  { name: 'sis', label: 'Sistema', field: 'status_sistema', align: 'center', sortable: true },
  { name: 'ultimo', label: 'Último registro', field: 'ultimo_evento', align: 'center', sortable: true, format: formatarData },
  { name: 'acao', label: '', field: 'acao', align: 'center' }
]

// No celular a tabela mostra só as colunas principais; o restante fica no desktop
const COLUNAS_CELULAR = ['data', 'pep', 'sap', 'notaSap', 'municipio', 'equipe', 'prog', 'sis', 'acao']
const colunasVisiveis = computed(() => $q.screen.lt.md
  ? COLUNAS_CELULAR
  : colCompletas.map(c => c.name))
const colunasTabela = computed(() => colCompletas.filter(c => colunasVisiveis.value.includes(c.name)))

const contagem = computed(() => {
  const c = { aplicar: 0, conferir: 0, sem_correspondencia: 0, ok: 0 }
  for (const l of linhas.value) c[l.acao] = (c[l.acao] || 0) + 1
  return c
})

const tiles = computed(() => [
  { key: 'aplicar', n: contagem.value.aplicar, label: 'Para atualizar', info: 'Mudança segura que o sistema aplica sozinho, como Não Iniciado para Andamento.' },
  { key: 'conferir', n: contagem.value.conferir, label: 'Para conferir', info: 'Situação que pede decisão da supervisão, como SAP repetido no sistema ou status divergente.' },
  { key: 'sem_correspondencia', n: contagem.value.sem_correspondencia, label: 'Sem correspondência', info: 'Obra da programação que não existe no sistema com esse SAP.' },
  { key: 'ok', n: contagem.value.ok, label: 'Em dia', info: 'Programação e sistema estão alinhados.' }
])

const GLOSSARIO_PROG = [
  ['Programada', 'visita agendada pela supervisão. A obra ainda não começou.'],
  ['Andamento', 'a obra já começou, mas ainda tem ligações pendentes ou uma visita nova agendada.'],
  ['Concluída', 'todas as ligações da obra foram executadas.'],
  ['Reprogramar', 'a visita foi remarcada pela supervisão.'],
  ['Cancelar', 'a obra saiu da programação. Não entra no progresso.']
]

const GLOSSARIO_SIS = [
  ['Não Iniciado', 'nenhum poste registrado ainda.'],
  ['Andamento', 'a equipe começou a obra no campo.'],
  ['Auditar', 'obra executada em campo. Falta dar baixa do medidor.'],
  ['Concluído', 'obra finalizada no sistema.'],
  ['Expurgo', 'nota expurgada. A obra não será executada.'],
  ['Sem Acesso', 'não foi possível acessar o local.']
]

const linhasAba = computed(() => {
  const q = (busca.value ?? '').trim().toLowerCase()
  return linhas.value.filter(l =>
    l.acao === aba.value &&
    (!q || [l.sap, l.municipio, l.equipe].some(v => String(v ?? '').toLowerCase().includes(q)))
  )
})

const ativas = computed(() => linhas.value.filter(l => l.status_programacao !== 'CANCELAR'))

function diasDesde (iso) {
  if (!iso) return null
  const d = new Date(`${iso}T00:00:00`)
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  return Math.round((hoje - d) / 86400000)
}

const kpis = computed(() => {
  const k = { total: ativas.value.length, concluidas: 0, andamento: 0, programadas: 0, paradas: 0 }
  for (const l of ativas.value) {
    if (l.status_programacao === 'CONCLUIDA') k.concluidas++
    if (l.status_programacao === 'ANDAMENTO') k.andamento++
    if (l.status_programacao === 'PROGRAMADA') k.programadas++
    if (l.ultimo_status === 'ANDAMENTO') k.paradas++
  }
  k.progresso = k.total ? Math.round(k.concluidas / k.total * 100) : 0
  return k
})

// Parada: o registro mais recente da obra é "Andamento" (não há visita programada depois)
const paradas = computed(() => ativas.value
  .filter(l => l.ultimo_status === 'ANDAMENTO')
  .map(l => ({ ...l, dias: diasDesde(l.ultimo_evento) }))
  .sort((a, b) => (b.dias ?? -1) - (a.dias ?? -1)))

const atrasadas = computed(() => ativas.value
  .filter(l => l.status_programacao === 'PROGRAMADA' && diasDesde(l.data_programada) > 0)
  .map(l => ({ ...l, dias: diasDesde(l.data_programada) }))
  .sort((a, b) => b.dias - a.dias))

const proximas = computed(() => ativas.value
  .filter(l => {
    const d = diasDesde(l.data_programada)
    return l.status_programacao === 'PROGRAMADA' && d !== null && d <= 0 && d >= -7
  })
  .map(l => ({ ...l, dias: diasDesde(l.data_programada) }))
  .sort((a, b) => b.dias - a.dias))

const porEquipe = computed(() => {
  const m = new Map()
  for (const l of ativas.value) {
    const e = l.equipe || '—'
    if (!m.has(e)) m.set(e, { equipe: e, total: 0, concluidas: 0, paradas: 0 })
    const r = m.get(e)
    r.total++
    if (l.status_programacao === 'CONCLUIDA') r.concluidas++
    if (l.ultimo_status === 'ANDAMENTO') r.paradas++
  }
  return [...m.values()]
    .map(r => ({ ...r, progresso: r.total ? Math.round(r.concluidas / r.total * 100) : 0 }))
    .sort((a, b) => b.total - a.total)
})

const pendentesPorMunicipio = computed(() => {
  const m = new Map()
  for (const l of ativas.value) {
    if (l.status_programacao === 'CONCLUIDA' || !l.municipio) continue
    m.set(l.municipio, (m.get(l.municipio) || 0) + 1)
  }
  return [...m].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1])
})

const ritmo = computed(() => tendencia.value
  .map((t, i, arr) => ({ ...t, delta: i ? t.concluidas - arr[i - 1].concluidas : 0 }))
  .reverse())

const oportunidades = computed(() => {
  const lista = []
  const longas = paradas.value.filter(p => p.dias > 15)
  if (longas.length) {
    lista.push({
      tipo: 'alerta', icone: 'pause_circle',
      titulo: `${longas.length} obras paradas há mais de 15 dias`,
      texto: `A mais antiga é a nota ${longas[0].sap}, parada há ${longas[0].dias} dias.`
    })
  }
  if (atrasadas.value.length) {
    lista.push({
      tipo: 'alerta', icone: 'schedule',
      titulo: `${atrasadas.value.length} visitas com data vencida`,
      texto: 'A data passou e a obra segue programada. Reagende ou confirme a execução.'
    })
  }
  if (proximas.value.length) {
    lista.push({
      tipo: 'ok', icone: 'event_available',
      titulo: `${proximas.value.length} visitas nos próximos 7 dias`,
      texto: 'Confirme equipe e material antes da data.'
    })
  }
  for (const [mun, n] of pendentesPorMunicipio.value.slice(0, 3)) {
    lista.push({
      tipo: 'oportunidade', icone: 'route',
      titulo: `${mun}: ${n} obras pendentes`,
      texto: 'Obras pendentes no mesmo município, boas para sair juntas numa mesma ida.'
    })
  }
  return lista
})

const colParadas = [
  { name: 'sap', label: 'Nota SAP', field: 'sap', align: 'left', sortable: true },
  { name: 'municipio', label: 'Município', field: 'municipio', align: 'left', sortable: true },
  { name: 'equipe', label: 'Equipe', field: 'equipe', align: 'left' },
  { name: 'ultimo', label: 'Último registro', field: 'ultimo_evento', align: 'left', format: formatarData },
  { name: 'dias', label: 'Parada há', field: 'dias', align: 'right', sortable: true }
]

const colAgenda = [
  { name: 'sap', label: 'Nota SAP', field: 'sap', align: 'left' },
  { name: 'municipio', label: 'Município', field: 'municipio', align: 'left' },
  { name: 'equipe', label: 'Equipe', field: 'equipe', align: 'left' },
  { name: 'data', label: 'Data prevista', field: 'data_programada', align: 'left', format: formatarData },
  { name: 'situacao', label: 'Situação', field: 'dias', align: 'right' }
]

// Liga cada obra da programação às notas do sistema pelo SAP, para desenhar no mapa com o status da planilha
const notasPorSap = computed(() => {
  const m = new Map()
  for (const n of notasStore.notas) {
    if (!n.projeto_info_sap) continue
    if (!m.has(n.projeto_info_sap)) m.set(n.projeto_info_sap, [])
    m.get(n.projeto_info_sap).push(n)
  }
  return m
})

const gruposMapa = computed(() => {
  const out = []
  for (const l of linhas.value) {
    for (const n of notasPorSap.value.get(l.sap) ?? []) {
      if (n.latitude == null || n.longitude == null) continue
      out.push({
        nota: n.nota,
        projeto_info_sap: l.sap,
        base: n.base,
        pep: n.pep,
        municipio: n.municipio || l.municipio,
        postes: n.postes,
        qtd_clientes: n.qtd_clientes,
        status: l.status_programacao,
        data_programada: l.data_programada,
        equipe: l.equipe,
        latitude: n.latitude,
        longitude: n.longitude
      })
    }
  }
  return out
})

const semCoordMapa = computed(() => linhas.value.length - new Set(gruposMapa.value.map(g => g.projeto_info_sap)).size)

const precisaAtualizar = computed(() =>
  !ultimaImportacao.value || new Date(ultimaImportacao.value.criado_em).toDateString() !== new Date().toDateString()
)

const ultimaTexto = computed(() => {
  const u = ultimaImportacao.value
  if (!u) return 'Nenhuma programação importada'
  const quando = new Date(u.criado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  const origem = u.origem === 'dropbox' ? 'Dropbox' : u.origem === 'agendador' ? 'agendador' : 'importação manual'
  return `Última atualização: ${quando} (${origem}) · ${u.notas} notas`
})

function formatarData (iso) {
  if (!iso) return '—'
  const [a, m, d] = iso.split('-')
  return `${d}/${m}/${a}`
}

// ── Implantação: postes e clientes por dia e por equipe ──
function isoLocal (d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const implInicio = ref(isoLocal(new Date()))
const implFim = ref(isoLocal(new Date()))
const implDados = ref(null)
// Primeiro dia com registros no app de campo (PWA)
const INICIO_PWA = '2026-10-19'
const implCarregando = ref(false)

function periodoRapido (tipo) {
  const hoje = new Date()
  const ontem = new Date(hoje)
  ontem.setDate(ontem.getDate() - 1)
  const inicio7 = new Date(hoje)
  inicio7.setDate(inicio7.getDate() - 6)
  if (tipo === 'hoje') { implInicio.value = isoLocal(hoje); implFim.value = isoLocal(hoje) }
  if (tipo === 'ontem') { implInicio.value = isoLocal(ontem); implFim.value = isoLocal(ontem) }
  if (tipo === '7dias') { implInicio.value = isoLocal(inicio7); implFim.value = isoLocal(hoje) }
}

async function carregarImplantacao () {
  if (!implInicio.value || !implFim.value) return
  implCarregando.value = true
  const { data, error } = await supabase.rpc('implantacao_resumo', { p_inicio: implInicio.value, p_fim: implFim.value })
  implCarregando.value = false
  if (error) {
    $q.notify({ type: 'negative', message: 'Erro ao carregar a implantação: ' + error.message, position: 'top', timeout: 6000 })
    return
  }
  implDados.value = data
}

const implLinhas = computed(() => implDados.value?.dias ?? [])

// Totais de postes e clientes por equipe no período inteiro
const implPorEquipe = computed(() => {
  const totais = new Map()
  for (const d of implDados.value?.dias ?? []) {
    for (const e of d.equipes ?? []) {
      const t = totais.get(e.equipe) ?? { equipe: e.equipe, postes: 0, clientes: 0 }
      t.postes += Number(e.postes) || 0
      t.clientes += Number(e.clientes) || 0
      totais.set(e.equipe, t)
    }
  }
  return [...totais.values()].sort((a, b) => b.postes - a.postes || b.clientes - a.clientes)
})

// Cada poste do período, com nota, PEP, número PG, equipe e hora
const implPostes = computed(() => (implDados.value?.dias ?? []).flatMap(d =>
  (d.postes_lista ?? []).map(p => ({ ...p, data: d.data, key: `${p.nota}-${p.pg}` }))))
const implBusca = ref('')

// PG incorreto: o número do poste precisa ter exatamente 8 dígitos
const PG_VALIDO = /^[0-9]{8}$/
const implPgIncorretos = computed(() => implPostes.value.filter(p => !PG_VALIDO.test(String(p.pg))))
const pgDialogAberto = ref(false)
const pgEdicao = ref(null)
const pgNovo = ref('')
const pgSalvando = ref(false)
const fotoAmpliada = ref(null)
const pgNovoValido = computed(() => PG_VALIDO.test(pgNovo.value || ''))
const colPgIncorreto = [
  { name: 'data', label: 'Data', field: 'data', align: 'center', sortable: true, format: formatarData },
  { name: 'hora', label: 'Hora', field: 'hora', align: 'center' },
  { name: 'nota', label: 'Nota', field: 'nota', align: 'center' },
  { name: 'projeto', label: 'Projeto SAP', field: 'projeto', align: 'center' },
  { name: 'pep', label: 'PEP', field: 'pep', align: 'center' },
  { name: 'pg', label: 'PG atual', field: 'pg', align: 'center' },
  { name: 'equipe', label: 'Equipe', field: 'equipe', align: 'center' },
  { name: 'acao', label: '', field: 'acao', align: 'center' }
]

function abrirEdicaoPg (p) {
  if (!exigir('editor')) return
  pgEdicao.value = p
  pgNovo.value = ''
  pgDialogAberto.value = true
}

// Poste antigo: já existia; some da contagem de implantados, mas a evidência fica guardada
const implAntigos = computed(() => (implDados.value?.antigos ?? []).map(a => ({ ...a, key: `${a.nota}-${a.pg}` })))
const colAntigos = [
  { name: 'data', label: 'Data', field: 'data', align: 'center', sortable: true, format: formatarData },
  { name: 'hora', label: 'Hora', field: 'hora', align: 'center' },
  { name: 'nota', label: 'Nota', field: 'nota', align: 'center' },
  { name: 'projeto', label: 'Projeto SAP', field: 'projeto', align: 'center' },
  { name: 'pep', label: 'PEP', field: 'pep', align: 'center' },
  { name: 'pg', label: 'PG', field: 'pg', align: 'center' },
  { name: 'equipe', label: 'Equipe', field: 'equipe', align: 'center' },
  { name: 'foto', label: 'Foto', field: 'foto', align: 'center' },
  { name: 'acao', label: '', field: 'acao', align: 'center' }
]

async function atualizarAntigo (p, antigo) {
  if (!exigir('editor')) return false
  const { error } = await supabase.rpc('implantacao_marcar_antigo', { p_nota: p.nota, p_pg: p.pg, p_antigo: antigo })
  if (error) {
    $q.notify({ type: 'negative', message: 'Não foi possível atualizar: ' + error.message, position: 'top', timeout: 5000 })
    return false
  }
  return true
}

async function marcarAntigo () {
  if (!pgEdicao.value) return
  pgSalvando.value = true
  const ok = await atualizarAntigo(pgEdicao.value, true)
  pgSalvando.value = false
  if (!ok) return
  $q.notify({ type: 'positive', message: 'Marcado como poste antigo. Não entra na contagem de implantados.', position: 'top', timeout: 3500 })
  pgDialogAberto.value = false
  carregarImplantacao()
}

async function voltarAContar (p) {
  if (!await atualizarAntigo(p, false)) return
  $q.notify({ type: 'positive', message: 'Poste voltou a contar como implantado', position: 'top', timeout: 2500 })
  carregarImplantacao()
}

async function salvarPg () {
  if (!pgNovoValido.value || !pgEdicao.value) return
  pgSalvando.value = true
  const { error } = await supabase.rpc('implantacao_corrigir_pg', {
    p_nota: pgEdicao.value.nota, p_pg_atual: pgEdicao.value.pg, p_pg_novo: pgNovo.value
  })
  pgSalvando.value = false
  if (error) {
    const msg = error.message.includes('PG_JA_EXISTE') ? 'Este PG já existe nesta nota.' : 'Não foi possível salvar: ' + error.message
    $q.notify({ type: 'negative', message: msg, position: 'top', timeout: 5000 })
    return
  }
  $q.notify({ type: 'positive', message: 'PG corrigido', position: 'top', timeout: 2500 })
  pgDialogAberto.value = false
  carregarImplantacao()
}
const colPostes = [
  { name: 'data', label: 'Data', field: 'data', align: 'center', sortable: true, format: formatarData },
  { name: 'hora', label: 'Hora', field: 'hora', align: 'center', sortable: true },
  { name: 'nota', label: 'Nota', field: 'nota', align: 'center', sortable: true },
  { name: 'projeto', label: 'Projeto SAP', field: 'projeto', align: 'center', sortable: true },
  { name: 'pep', label: 'PEP', field: 'pep', align: 'center', sortable: true },
  { name: 'pg', label: 'Poste (PG)', field: 'pg', align: 'center', sortable: true },
  { name: 'equipe', label: 'Equipe', field: 'equipe', align: 'center', sortable: true }
]

// Imagem da implantação para compartilhar (WhatsApp): usa o botão de compartilhar do aparelho, ou baixa o arquivo
const imagemGerando = ref(false)
async function compartilharImagemImplantacao () {
  imagemGerando.value = true
  try {
    const blob = await gerarImagemImplantacao(implDados.value, { inicio: implInicio.value, fim: implFim.value })
    const nome = `implantacao_${implInicio.value}_${implFim.value}.png`
    const arquivo = new File([blob], nome, { type: 'image/png' })
    if (navigator.canShare?.({ files: [arquivo] })) {
      await navigator.share({ files: [arquivo], title: 'Implantação de postes' })
    } else {
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = nome
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
  } catch (e) {
    if (e.name !== 'AbortError') {
      $q.notify({ type: 'negative', message: 'Não foi possível gerar a imagem: ' + e.message, position: 'top', timeout: 5000 })
    }
  } finally {
    imagemGerando.value = false
  }
}

// Previsão da programação (planilha) no período, por obra: não é produção registrada no app
const implProgramado = computed(() => {
  // Só entram datas anteriores ao início dos registros no app: antes disso não há produção registrada
  const lista = linhas.value
    .filter(l => l.status_programacao !== 'CANCELAR' && l.data_programada &&
      l.data_programada >= implInicio.value && l.data_programada <= implFim.value &&
      l.data_programada < INICIO_PWA)
    .map(l => ({ ...l, key: l.sap }))
    .sort((a, b) => b.data_programada.localeCompare(a.data_programada) || String(a.equipe).localeCompare(String(b.equipe)))
  return {
    lista,
    obras: lista.length,
    postes: lista.reduce((s, l) => s + (Number(l.postes) || 0), 0),
    apontados: lista.reduce((s, l) => s + (Number(l.postes_apontados) || 0), 0)
  }
})
const colProgramado = [
  { name: 'data', label: 'Data', field: 'data_programada', align: 'center', format: formatarData },
  { name: 'equipe', label: 'Equipe', field: 'equipe', align: 'center' },
  { name: 'pep', label: 'PEP', field: 'pep', align: 'center' },
  { name: 'sap', label: 'Projeto SAP', field: 'sap', align: 'center' },
  { name: 'postes', label: 'Previstos', field: 'postes', align: 'center', format: v => v ?? 0 },
  { name: 'apontados', label: 'Apontados', field: 'postes_apontados', align: 'center', format: v => v ?? '—' },
  { name: 'acao', label: '', field: 'acao', align: 'center' }
]

const colImplantacao = [
  { name: 'data', label: 'Data', field: 'data', align: 'center', sortable: true, format: formatarData },
  { name: 'postes', label: 'Postes', field: 'postes', align: 'center', sortable: true },
  { name: 'apontados', label: 'Apontados', field: 'apontados', align: 'center', sortable: true },
  { name: 'clientes', label: 'Clientes', field: 'clientes', align: 'center', sortable: true },
  { name: 'equipes', label: 'Por equipe', field: 'equipes', align: 'left' }
]

watch([secao, implInicio, implFim], ([s]) => { if (s === 'implantacao') carregarImplantacao() })

async function carregar () {
  const [{ data: v }, { data: imp }, { data: cfg }, { data: tend }] = await Promise.all([
    fetchAll(() => supabase.from('programacao_comparativo').select('*').order('sap')),
    supabase.from('programacao_importacoes').select('*').order('criado_em', { ascending: false }).limit(1),
    supabase.from('configuracoes').select('valor').eq('chave', CONFIG_KEY).maybeSingle(),
    supabase.rpc('programacao_tendencia')
  ])
  linhas.value = v || []
  ultimaImportacao.value = imp?.[0] || null
  dropboxUrl.value = cfg?.valor || ''
  tendencia.value = tend || []
}

// Qualquer caminho de importação passa por aqui: grava a programação e aplica as mudanças seguras
async function importarBuffer (buffer, { origem, arquivo }) {
  if (!exigir('admin')) return
  ocupado.value = true
  try {
    const { registros, lidas, ignoradas } = lerProgramacao(buffer)
    const hash = await hashArquivo(buffer)
    const { error } = await supabase.rpc('importar_programacao', {
      p_registros: registros, p_origem: origem, p_arquivo: arquivo, p_hash: hash
    })
    if (error) throw error
    const { data: ap, error: erroAplicar } = await supabase.rpc('aplicar_programacao', { p_saps: null })
    if (erroAplicar) throw erroAplicar
    await Promise.all([carregar(), notasStore.fetchNotas()])
    const atualizadas = ap?.aplicados ?? 0
    $q.notify({
      type: 'positive', icon: 'event_available', position: 'top', timeout: 4500,
      message: `${registros.length} notas na programação (${lidas} linhas)` +
        (atualizadas ? ` · ${atualizadas} atualizadas no sistema` : '') +
        (ignoradas ? ` · ${ignoradas} linhas com status desconhecido` : '')
    })
  } catch (e) {
    $q.notify({ type: 'negative', message: 'Erro na importação: ' + e.message, position: 'top', timeout: 6000 })
  } finally {
    ocupado.value = false
  }
}

async function onArquivo (e) {
  const file = e.target.files[0]
  if (!file || !exigir('admin')) return
  e.target.value = ''
  await importarBuffer(await file.arrayBuffer(), { origem: 'upload', arquivo: file.name })
}

async function sincronizarDropbox () {
  if (!exigir('admin')) return
  if (!dropboxUrl.value) { abrirConfig(); return }
  ocupado.value = true
  try {
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/dropbox-proxy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
      body: JSON.stringify({ url: dropboxUrl.value })
    })
    const payload = await res.json()
    if (payload.error) throw new Error(payload.error)
    const binario = atob(payload.b64)
    const bytes = new Uint8Array(binario.length)
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i)
    ocupado.value = false
    await importarBuffer(bytes.buffer, { origem: 'dropbox', arquivo: NOME_ARQUIVO })
  } catch (e) {
    ocupado.value = false
    $q.notify({ type: 'negative', message: 'Erro ao sincronizar: ' + e.message, position: 'top', timeout: 6000 })
  }
}

function abrirConfig () {
  if (!exigir('admin')) return
  configUrl.value = dropboxUrl.value
  configAberta.value = true
}

async function salvarConfig () {
  const url = configUrl.value.trim()
  const { error } = await supabase.from('configuracoes').upsert({ chave: CONFIG_KEY, valor: url }, { onConflict: 'chave' })
  if (error) {
    $q.notify({ type: 'negative', message: 'Não foi possível salvar o link: ' + error.message, position: 'top' })
    return
  }
  dropboxUrl.value = url
  configAberta.value = false
  sincronizarDropbox()
}

async function aplicarUma (linha) {
  if (!exigir('admin')) return
  aplicando.value = linha.sap
  const { error } = await supabase.rpc('aplicar_programacao', { p_saps: [linha.sap] })
  aplicando.value = null
  if (error) {
    $q.notify({ type: 'negative', message: 'Erro ao atualizar: ' + error.message, position: 'top' })
    return
  }
  await Promise.all([carregar(), notasStore.fetchNotas()])
}

function confirmarAplicarTodas () {
  if (!exigir('admin')) return
  $q.dialog({
    title: `Atualizar ${contagem.value.aplicar} notas no sistema?`,
    message: 'Só avança o status (ex.: Não Iniciado → Andamento). Nada que já esteja concluído, expurgado ou sem acesso é alterado.',
    cancel: { label: 'Voltar', flat: true },
    ok: { label: 'Atualizar', color: 'positive', unelevated: true }
  }).onOk(async () => {
    const { data, error } = await supabase.rpc('aplicar_programacao', { p_saps: null })
    if (error) {
      $q.notify({ type: 'negative', message: 'Erro ao atualizar: ' + error.message, position: 'top' })
      return
    }
    await Promise.all([carregar(), notasStore.fetchNotas()])
    $q.notify({ type: 'positive', message: `${data?.aplicados ?? 0} notas atualizadas.`, position: 'top' })
  })
}

const mapaAberto = ref(false)

onMounted(() => {
  carregar()
  notasStore.fetchNotas()
})

// Ao recarregar a página, volta para a última seção e os filtros que o usuário estava usando
usarEstadoPersistido('programacao', {
  secao, aba, buscaCompleta, equipeCompleta, statusCompleta,
  dataInicioCompleta, dataFimCompleta, filtrosColunas, implInicio, implFim
})
</script>

<style scoped>
.prog-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 12px; }
.prog-titulo { font-size: 22px; font-weight: 800; letter-spacing: -0.01em; }
.prog-sub { font-size: 13px; color: var(--text-secondary); margin-top: 2px; }
.prog-acoes { display: flex; flex-wrap: wrap; gap: 8px; }
.prog-alerta { background: #fff3e0; color: #7c4a03; }

.prog-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-top: 16px; }
.prog-tile {
  border-radius: 14px; padding: 14px 16px; background: #f8fafc;
  border-left: 4px solid #cbd5e1;
}
.prog-tile-n { font-size: 26px; font-weight: 800; font-variant-numeric: tabular-nums; }
.prog-tile-l { font-size: 12px; font-weight: 600; color: #64748b; }
.prog-tile--aplicar { border-left-color: #43a047; }
.prog-tile--conferir { border-left-color: #fb8c00; }
.prog-tile--sem_correspondencia { border-left-color: #90a4ae; }
.prog-tile--ok { border-left-color: #1e88e5; }

.prog-barra { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.prog-busca { min-width: 340px; }
.prog-filtro { min-width: 180px; }
.prog-filtros-colunas td { padding: 6px 8px; }
.prog-filtro-coluna { min-width: 110px; }

@media (max-width: 1023px) {
  .prog-head { flex-direction: column; align-items: flex-start; gap: 10px; }
  .prog-acoes { width: 100%; flex-wrap: wrap; }
  .prog-acoes > * { flex: 1 1 200px; }
  .prog-barra > * { flex: 1 1 100%; min-width: 0; }
  .prog-busca, .prog-filtro { min-width: 0; }
  .prog-filtro-coluna { min-width: 90px; }
  .prog-tabela :deep(th),
  .prog-tabela :deep(td) { white-space: normal; padding: 6px 8px; font-size: 13px; }
}
.prog-filtro-coluna :deep(input) { text-align: center; }
.prog-rolagem-dica { display: flex; align-items: center; gap: 4px; font-size: 13px; color: #475569; }
.prog-rolagem-dica span { display: inline-flex; align-items: center; gap: 6px; }
.prog-tabela :deep(.q-table__middle) { overflow-x: auto; }
.impl-eq-linha { margin-bottom: 12px; }
.impl-eq-topo { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; color: #0f172a; }
.impl-eq-topo span { color: #475569; font-weight: 600; white-space: nowrap; }
.impl-eq-barra { height: 8px; border-radius: 4px; background: #e2e8f0; overflow: hidden; margin-top: 5px; }
.impl-eq-barra i { display: block; height: 100%; border-radius: 4px; background: linear-gradient(90deg, #1d4ed8, #38bdf8); }
.impl-eq-celula { white-space: nowrap; line-height: 1.5; }
.impl-eq-celula b { color: #1d4ed8; }

.prog-chip {
  display: inline-block; font-size: 11.5px; font-weight: 700; padding: 3px 9px; border-radius: 10px;
  background: #e2e8f0; color: #334155;
}
.prog-chip--concluida { background: #e8f5e9; color: #2e7d32; }
.prog-chip--andamento { background: #fff3e0; color: #e65100; }
.prog-chip--programada { background: #e3f2fd; color: #1565c0; }
.prog-chip--reprogramar { background: #f3e5f5; color: #6a1b9a; }
.prog-chip--cancelar { background: #eceff1; color: #546e7a; }
.prog-data { font-size: 11.5px; color: #64748b; margin-top: 2px; }
.prog-sis { font-size: 13px; font-weight: 600; }
.prog-aviso { font-size: 11.5px; color: #b26a00; font-weight: 600; }
.prog-sis-linha { font-size: 12px; color: #334155; font-variant-numeric: tabular-nums; }

.prog-painel-topo { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-bottom: 12px; }
.prog-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; }
.prog-kpi { border-radius: 14px; padding: 14px 16px; background: #fff; box-shadow: 0 1px 3px rgba(15,23,42,0.06); }
.prog-kpi-n { font-size: 28px; font-weight: 800; font-variant-numeric: tabular-nums; }
.prog-kpi-l { font-size: 12px; font-weight: 600; color: #64748b; }
.prog-kpi--destaque { background: linear-gradient(135deg, #1d4ed8, #1e88e5); color: #fff; }
.prog-kpi--destaque .prog-kpi-l { color: rgba(255,255,255,0.8); }
.prog-kpi--parada { border-left: 4px solid #e65100; }
.prog-kpi--atraso { border-left: 4px solid #c62828; }
.prog-barra-fundo { height: 6px; border-radius: 3px; background: rgba(255,255,255,0.25); margin-top: 8px; overflow: hidden; }
.prog-barra-fundo i { display: block; height: 100%; background: #fff; border-radius: 3px; }

.prog-card { background: #fff; border-radius: 16px; padding: 14px 16px; box-shadow: 0 1px 3px rgba(15,23,42,0.06); min-width: 0; }
.prog-duas { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 12px; }
.prog-sec-titulo { display: flex; align-items: center; gap: 6px; font-size: 14px; font-weight: 800; margin-bottom: 10px; }
.prog-sec-titulo small { font-weight: 500; color: #64748b; margin-left: 4px; }

.prog-insight { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; margin-bottom: 8px; background: #f8fafc; }
.prog-insight:last-child { margin-bottom: 0; }
.prog-insight-titulo { font-weight: 700; font-size: 14px; }
.prog-insight-texto { font-size: 12.5px; color: var(--text-secondary); }
.prog-insight--alerta { background: #fff3e0; }
.prog-insight--alerta > .q-icon { color: #e65100; }
.prog-insight--ok { background: #e8f5e9; }
.prog-insight--ok > .q-icon { color: #2e7d32; }
.prog-insight--oportunidade { background: #e3f2fd; }
.prog-insight--oportunidade > .q-icon { color: #1565c0; }

.prog-dias { font-weight: 700; font-variant-numeric: tabular-nums; color: #334155; }
.prog-dias--alerta { color: #c62828; }

.prog-eq { width: 100%; }
.prog-eq th { font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; }
.prog-mini { position: relative; height: 18px; border-radius: 9px; background: #eef2f9; min-width: 90px; overflow: hidden; }
.prog-mini i { position: absolute; left: 0; top: 0; bottom: 0; background: #43a047; border-radius: 9px; }
.prog-mini span { position: relative; font-size: 11.5px; font-weight: 700; line-height: 18px; padding-left: 6px; }

.prog-ritmo { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; padding: 6px 0; border-bottom: 1px dashed #e2e8f0; font-size: 13px; }
.prog-ritmo:last-child { border-bottom: none; }
.prog-ritmo-dia { font-weight: 700; min-width: 76px; }
.prog-delta { font-weight: 700; font-size: 12px; padding: 1px 7px; border-radius: 9px; background: #eef2f9; color: #64748b; }
.prog-delta--pos { background: #e8f5e9; color: #2e7d32; }
.prog-delta--neg { background: #ffebee; color: #c62828; }

.body--dark .prog-kpi, .body--dark .prog-card { background: #111c2e; }
.body--dark .prog-insight { background: #0f1a2b; }
.body--dark .prog-eq th { color: #94a3b8; }
.prog-muted { color: var(--text-muted); font-size: 12.5px; }

.body--dark .prog-sub { color: #94a3b8; }
.body--dark .prog-tile { background: #111c2e; }
.body--dark .prog-tile-l { color: #94a3b8; }
.body--dark .prog-alerta { background: #3a2a10; color: #ffcc80; }
</style>
