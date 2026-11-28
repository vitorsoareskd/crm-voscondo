import React, { useEffect, useState, useMemo } from 'react';
import {
  FileText,
  Bell,
  AlertCircle,
  Calendar as CalendarIcon,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
  Building2,
  Sparkles,
  X,
  StickyNote,
  ArrowLeft,
  Edit3
} from 'lucide-react';
import { formatarMoeda } from '../../utils/pricingEngine';
import { subscribeToCollection, saveCollectionToFirestore } from '../../lib/firebase';
import { Condominio } from '../../types';

interface Contrato {
  id: string;
  condominio_id: string;
  condominio_nome?: string;
  valor_honorarios: number;
  data_vencimento: string;
  meses_vigencia: number;
}

export interface EventoAgendaNotificacao {
  id: string;
  titulo: string;
  descricao: string;
  condominioNome: string;
  data: string; // YYYY-MM-DD
  horario: string; // HH:mm
  tipo: 'Contrato' | 'Assembleia' | 'Manutenção' | 'Lembrete';
  concluido?: boolean;
}

export interface AnotacaoComercial {
  id: string;
  titulo: string;
  texto: string;
  condominioNome?: string;
  criadoEm: string;
}

interface PaginaDetalheItem {
  id: string;
  rawId: string;
  origem: 'contrato' | 'agenda' | 'anotacao';
  appTitle: string;
  titulo: string;
  subtitulo: string;
  textoCompleto: string;
  tempoLabel: string;
}

interface ContratosAlertasProps {
  condominios?: Condominio[];
}

const NOMES_MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro'
];

const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const IDS_AGENDA_FICTICIOS = ['ag-101'];

const getInitialAgenda = (): EventoAgendaNotificacao[] => {
  return [];
};

export const ContratosAlertas: React.FC<ContratosAlertasProps> = ({ condominios = [] }) => {
  const [abaInterna, setAbaInterna] = useState<'notificacoes_iphone' | 'agenda_calendario'>('notificacoes_iphone');

  // Contratos do banco
  const [contratos, setContratos] = useState<Contrato[]>(() => {
    try {
      const saved = localStorage.getItem('vos_contratos_alertas');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  useEffect(() => {
    const unsub = subscribeToCollection<Contrato>('contratos', (data) => {
      if (data && data.length > 0) setContratos(data);
    }, []);
    return () => unsub();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('vos_contratos_alertas', JSON.stringify(contratos));
      saveCollectionToFirestore('contratos', contratos);
    } catch {}
  }, [contratos]);

  // Eventos da Agenda do Calendário com Notificação
  const [eventosAgenda, setEventosAgenda] = useState<EventoAgendaNotificacao[]>(() => {
    try {
      const saved = localStorage.getItem('vos_eventos_agenda_contratos');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((ev) => !IDS_AGENDA_FICTICIOS.includes(ev.id));
        }
      }
      return getInitialAgenda();
    } catch {
      return getInitialAgenda();
    }
  });

  useEffect(() => {
    const unsub = subscribeToCollection<EventoAgendaNotificacao>(
      'eventosAgendaContratos',
      (data) => {
        if (Array.isArray(data)) {
          setEventosAgenda(data.filter((ev) => !IDS_AGENDA_FICTICIOS.includes(ev.id)));
        }
      },
      getInitialAgenda()
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('vos_eventos_agenda_contratos', JSON.stringify(eventosAgenda));
      saveCollectionToFirestore('eventosAgendaContratos', eventosAgenda);
    } catch {}
  }, [eventosAgenda]);

  // Anotações Comerciais (persistidas no localStorage e Firestore)
  const [anotacoes, setAnotacoes] = useState<AnotacaoComercial[]>(() => {
    try {
      const saved = localStorage.getItem('vos_anotacoes_crm');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      return [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const unsub = subscribeToCollection<AnotacaoComercial>(
      'anotacoesCrm',
      (data) => {
        if (data && data.length > 0) setAnotacoes(data);
      },
      []
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('vos_anotacoes_crm', JSON.stringify(anotacoes));
      saveCollectionToFirestore('anotacoesCrm', anotacoes);
    } catch {}
  }, [anotacoes]);

  // Modal de Criar/Editar Anotação
  const [modalNovaAnotacao, setModalNovaAnotacao] = useState(false);
  const [editandoAnotacaoId, setEditandoAnotacaoId] = useState<string | null>(null);
  const [tituloAnotacao, setTituloAnotacao] = useState('');
  const [textoAnotacao, setTextoAnotacao] = useState('');
  const [condominioAnotacao, setCondominioAnotacao] = useState('');

  // Nova Página de Leitura Completa (Notificação ou Anotação)
  const [paginaDetalhe, setPaginaDetalhe] = useState<PaginaDetalheItem | null>(null);

  // Modal/Formulário para novo Contrato ou Evento na Agenda
  const [modalNovoContrato, setModalNovoContrato] = useState(false);
  const [novoCondoId, setNovoCondoId] = useState(condominios[0]?.id || 'COND-101');
  const [novoValorHon, setNovoValorHon] = useState('1650');
  const [novaDataVenc, setNovaDataVenc] = useState('');
  const [novosMesesVig, setNovosMesesVig] = useState('12');

  // Estados do Calendário de Agenda
  const hoje = new Date();
  const [mesCal, setMesCal] = useState(hoje.getMonth());
  const [anoCal, setAnoCal] = useState(hoje.getFullYear());
  const [diaSelecionado, setDiaSelecionado] = useState<string>(
    `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`
  );

  const [tituloEvento, setTituloEvento] = useState('');
  const [descricaoEvento, setDescricaoEvento] = useState('');
  const [condominioEvento, setCondominioEvento] = useState(condominios[0]?.nome || 'Residencial Cabral Cruz');
  const [horarioEvento, setHorarioEvento] = useState('09:00');
  const [tipoEvento, setTipoEvento] = useState<EventoAgendaNotificacao['tipo']>('Contrato');

  const getDiasParaVencer = (dataStr: string) => {
    const h = new Date();
    h.setHours(0, 0, 0, 0);
    const v = new Date(dataStr + 'T00:00:00');
    const diffTime = v.getTime() - h.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  const getMesesParaVencer = (dataVencimento: string) => {
    return Math.floor(getDiasParaVencer(dataVencimento) / 30);
  };

  const handleAdicionarContrato = (e: React.FormEvent) => {
    e.preventDefault();
    if (!novaDataVenc) return;
    const condoObj = condominios.find((c) => c.id === novoCondoId);
    const novo: Contrato = {
      id: `CTR-${Date.now().toString().slice(-4)}`,
      condominio_id: novoCondoId,
      condominio_nome: condoObj?.nome || novoCondoId,
      valor_honorarios: Number(novoValorHon) || 0,
      data_vencimento: novaDataVenc,
      meses_vigencia: Number(novosMesesVig) || 12
    };
    setContratos((prev) => [novo, ...prev]);
    setModalNovoContrato(false);
    setNovaDataVenc('');
  };

  const handleAdicionarEventoAgenda = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tituloEvento.trim() || !diaSelecionado) return;
    const novoEv: EventoAgendaNotificacao = {
      id: `AG-${Date.now().toString().slice(-4)}`,
      titulo: tituloEvento.trim(),
      descricao: descricaoEvento.trim() || 'Agendamento registrado no calendário de contratos.',
      condominioNome: condominioEvento,
      data: diaSelecionado,
      horario: horarioEvento || '09:00',
      tipo: tipoEvento,
      concluido: false
    };
    setEventosAgenda((prev) => [novoEv, ...prev]);
    setTituloEvento('');
    setDescricaoEvento('');
  };

  const handleRemoverContrato = (id: string) => {
    setContratos((prev) => prev.filter((c) => c.id !== id));
  };

  const handleRemoverEvento = (id: string) => {
    setEventosAgenda((prev) => prev.filter((ev) => ev.id !== id));
  };

  const toggleConcluirEvento = (id: string) => {
    setEventosAgenda((prev) =>
      prev.map((ev) => (ev.id === id ? { ...ev, concluido: !ev.concluido } : ev))
    );
  };

  const abrirModalNovaAnotacao = () => {
    setEditandoAnotacaoId(null);
    setTituloAnotacao('');
    setTextoAnotacao('');
    setCondominioAnotacao('');
    setModalNovaAnotacao(true);
  };

  const abrirModalEditarAnotacao = (anot: AnotacaoComercial) => {
    setEditandoAnotacaoId(anot.id);
    setTituloAnotacao(anot.titulo);
    setTextoAnotacao(anot.texto);
    setCondominioAnotacao(anot.condominioNome || '');
    setModalNovaAnotacao(true);
  };

  const handleSalvarAnotacao = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tituloAnotacao.trim() || !textoAnotacao.trim()) return;

    const dataFormatada = new Date().toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    if (editandoAnotacaoId) {
      setAnotacoes((prev) =>
        prev.map((a) =>
          a.id === editandoAnotacaoId
            ? {
                ...a,
                titulo: tituloAnotacao.trim(),
                texto: textoAnotacao.trim(),
                condominioNome: condominioAnotacao.trim() || undefined
              }
            : a
        )
      );
      if (paginaDetalhe && paginaDetalhe.rawId === editandoAnotacaoId) {
        setPaginaDetalhe({
          ...paginaDetalhe,
          titulo: tituloAnotacao.trim(),
          subtitulo: condominioAnotacao.trim() ? `Condomínio: ${condominioAnotacao.trim()}` : 'Anotação Comercial',
          textoCompleto: textoAnotacao.trim()
        });
      }
    } else {
      const nova: AnotacaoComercial = {
        id: `ANOT-${Date.now().toString().slice(-5)}`,
        titulo: tituloAnotacao.trim(),
        texto: textoAnotacao.trim(),
        condominioNome: condominioAnotacao.trim() || undefined,
        criadoEm: dataFormatada
      };
      setAnotacoes((prev) => [nova, ...prev]);
    }

    setModalNovaAnotacao(false);
    setEditandoAnotacaoId(null);
    setTituloAnotacao('');
    setTextoAnotacao('');
    setCondominioAnotacao('');
  };

  const handleRemoverAnotacao = (id: string) => {
    setAnotacoes((prev) => prev.filter((a) => a.id !== id));
    if (paginaDetalhe?.rawId === id) {
      setPaginaDetalhe(null);
    }
  };

  // Unificar Notificações para a Barra Estilo iPhone (iOS Notification Center)
  const notificacoesIphone = useMemo(() => {
    const itemsContratos = contratos.map((c) => {
      const dias = getDiasParaVencer(c.data_vencimento);
      const meses = getMesesParaVencer(c.data_vencimento);
      const condoNome =
        c.condominio_nome ||
        condominios.find((cd) => cd.id === c.condominio_id)?.nome ||
        `Condomínio ${c.condominio_id}`;
      const urgente = dias <= 60;

      return {
        id: `notif-ctr-${c.id}`,
        rawId: c.id,
        origem: 'contrato' as const,
        appTitle: 'VOS CONTRATOS • ALERTA',
        tempoLabel:
          dias < 0
            ? `Vencido há ${Math.abs(dias)}d`
            : dias === 0
            ? 'Vence Hoje'
            : meses <= 2
            ? `Faltam ${dias} dias`
            : `Em ${meses} meses`,
        titulo: `${condoNome} (Contrato #${c.id})`,
        subtitulo: `Honorários: ${formatarMoeda(c.valor_honorarios)} • Vencimento: ${c.data_vencimento.split('-').reverse().join('/')}`,
        detalhe: urgente
          ? '⚠️ Atenção: Prazo de renovação próximo. Agende alinhamento com o Síndico e Conselho.'
          : 'Vigência ativa e monitorada automaticamente pela central.',
        urgente,
        corIcone: urgente ? 'bg-amber-500 text-slate-950' : 'bg-[#2d5a32] text-white'
      };
    });

    const itemsAgenda = eventosAgenda.map((ev) => {
      const dias = getDiasParaVencer(ev.data);
      const urgente = dias >= 0 && dias <= 7 && !ev.concluido;

      return {
        id: `notif-ag-${ev.id}`,
        rawId: ev.id,
        origem: 'agenda' as const,
        appTitle: `VOS AGENDA • ${ev.tipo.toUpperCase()}`,
        tempoLabel:
          ev.concluido
            ? 'Concluído'
            : dias === 0
            ? `Hoje às ${ev.horario}`
            : dias === 1
            ? `Amanhã às ${ev.horario}`
            : dias < 0
            ? `${Math.abs(dias)}d atrás`
            : `Em ${dias} dias (${ev.horario})`,
        titulo: `${ev.titulo} — ${ev.condominioNome}`,
        subtitulo: `Data: ${ev.data.split('-').reverse().join('/')} às ${ev.horario}`,
        detalhe: ev.descricao,
        urgente,
        concluido: ev.concluido,
        corIcone: ev.concluido
          ? 'bg-emerald-600 text-white'
          : urgente
          ? 'bg-rose-500 text-white'
          : 'bg-[#1c3220] text-amber-300'
      };
    });

    const itemsAnotacoes = anotacoes.map((a) => ({
      id: `notif-anot-${a.id}`,
      rawId: a.id,
      origem: 'anotacao' as const,
      appTitle: 'VOS ANOTAÇÃO',
      tempoLabel: a.criadoEm,
      titulo: a.titulo,
      subtitulo: a.condominioNome ? `Condomínio: ${a.condominioNome}` : 'Anotação Comercial',
      detalhe: a.texto,
      urgente: false,
      concluido: false,
      corIcone: 'bg-amber-500 text-slate-950'
    }));

    return [...itemsAnotacoes, ...itemsAgenda, ...itemsContratos];
  }, [contratos, eventosAgenda, anotacoes, condominios]);

  // Geração da grade do calendário
  const diasDoMes = useMemo(() => {
    const primeiroDia = new Date(anoCal, mesCal, 1).getDay();
    const totalDias = new Date(anoCal, mesCal + 1, 0).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < primeiroDia; i++) cells.push(null);
    for (let d = 1; d <= totalDias; d++) {
      cells.push(`${anoCal}-${String(mesCal + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
    return cells;
  }, [anoCal, mesCal]);

  const contarEventosNoDia = (iso: string) => {
    const ctrs = contratos.filter((c) => c.data_vencimento === iso).length;
    const evs = eventosAgenda.filter((e) => e.data === iso).length;
    return ctrs + evs;
  };

  return (
    <div className="vos-flyer-white p-6 space-y-5">
      {/* CABEÇALHO E SELETOR DE ABAS (BARRA IPHONE VS AGENDA NO CALENDÁRIO) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="bg-[#1c3220] p-2.5 rounded-2xl text-amber-300 shadow-xs">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-base text-[#1c3220] flex items-center gap-2">
              <span>Gestão e Alertas de Contratos & Agenda</span>
              <span className="text-[10px] bg-amber-100 text-amber-900 px-2.5 py-0.5 rounded-full font-bold border border-amber-300">
                {notificacoesIphone.length} Notificações Ativas
              </span>
            </h3>
            <p className="text-xs text-slate-500">
              Central estilo Barra de Notificações do iPhone sincronizada com a Agenda de Contratos e Lembretes.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Abas Internas */}
          <div className="bg-[#f2f5f1] p-1 rounded-xl border border-slate-200 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setAbaInterna('notificacoes_iphone')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                abaInterna === 'notificacoes_iphone'
                  ? 'bg-[#1c3220] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#1c3220]'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Barra de Notificação</span>
            </button>
            <button
              type="button"
              onClick={() => setAbaInterna('agenda_calendario')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                abaInterna === 'agenda_calendario'
                  ? 'bg-[#2d5a32] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#1c3220]'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              <span>Agenda no Calendário</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setModalNovoContrato(true)}
            className="px-3.5 py-2 bg-[#2d5a32] hover:bg-[#1f4223] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Contrato</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* ABA 1: BARRA DE NOTIFICAÇÕES ESTILO IPHONE + PAINEL DE ANOTAÇÕES          */}
      {/* ========================================================================= */}
      {abaInterna === 'notificacoes_iphone' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* COLUNA ESQUERDA (7 cols): CENTRAL DE NOTIFICAÇÕES VOS (ATÉ 3 VISÍVEIS + SCROLL) */}
          <div className="lg:col-span-7 bg-gradient-to-b from-[#132417] via-[#1c3220] to-[#0f1d12] rounded-3xl p-5 sm:p-6 text-white shadow-xl border border-emerald-800/60 flex flex-col space-y-4">
            {/* Topo estilo Lock Screen / Dynamic Island do iPhone */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="bg-black/60 border border-white/15 px-3.5 py-1 rounded-full flex items-center gap-2 shadow-inner">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                  <span className="text-[11px] font-bold tracking-wide text-emerald-100">
                    Central de Notificações VOS
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAbaInterna('agenda_calendario')}
                  className="text-[11px] bg-white/10 hover:bg-white/20 text-white backdrop-blur-md px-3 py-1.5 rounded-full font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <CalendarIcon className="w-3.5 h-3.5 text-amber-300" />
                  <span>+ Agendar no Calendário</span>
                </button>
                <button
                  type="button"
                  onClick={abrirModalNovaAnotacao}
                  className="text-[11px] bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 py-1.5 rounded-full font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                >
                  <StickyNote className="w-3.5 h-3.5" />
                  <span>+ Criar Anotação</span>
                </button>
              </div>
            </div>

            {/* Lista de Banners translúcidos estilo iOS (até 3 visíveis, a partir da 4ª usa scroll) */}
            {notificacoesIphone.length === 0 ? (
              <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-3xl p-8 text-center text-xs text-emerald-100/80">
                Nenhuma notificação ativa no momento. Clique em <strong>"Agendar no Calendário"</strong>, <strong>"Criar Anotação"</strong> ou <strong>"Novo Contrato"</strong> para criar alertas.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[345px] overflow-y-auto pr-1">
                {notificacoesIphone.map((item) => (
                  <div
                    key={item.id}
                    onClick={() =>
                      setPaginaDetalhe({
                        id: item.id,
                        rawId: item.rawId,
                        origem: item.origem,
                        appTitle: item.appTitle,
                        titulo: item.titulo,
                        subtitulo: item.subtitulo,
                        textoCompleto: item.detalhe,
                        tempoLabel: item.tempoLabel
                      })
                    }
                    className={`group relative rounded-2xl p-3.5 backdrop-blur-xl transition-all duration-200 border shadow-lg hover:scale-[1.005] cursor-pointer ${
                      item.urgente
                        ? 'bg-white/95 text-slate-900 border-amber-300/90'
                        : 'bg-white/90 text-slate-900 border-white/40 hover:bg-white'
                    }`}
                  >
                    {/* Linha Superior Estilo iOS: Ícone do App + Nome do App + Horário/Prazo */}
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className={`w-6 h-6 rounded-lg flex items-center justify-center shadow-xs shrink-0 ${item.corIcone}`}>
                          {item.origem === 'contrato' ? (
                            <FileText className="w-3.5 h-3.5" />
                          ) : item.origem === 'anotacao' ? (
                            <StickyNote className="w-3.5 h-3.5" />
                          ) : (
                            <Bell className="w-3.5 h-3.5" />
                          )}
                        </div>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 truncate">
                          {item.appTitle}
                        </span>
                        {item.urgente && (
                          <span className="text-[9px] bg-amber-400/30 text-amber-900 border border-amber-400 px-2 py-0.5 rounded-full font-bold shrink-0">
                            Prioridade
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <span
                          className={`text-[10px] font-semibold ${
                            item.urgente ? 'text-rose-600 font-bold' : 'text-slate-500'
                          }`}
                        >
                          {item.tempoLabel}
                        </span>

                        {item.origem === 'agenda' && (
                          <button
                            type="button"
                            onClick={() => toggleConcluirEvento(item.rawId)}
                            className={`p-1 rounded-full transition cursor-pointer ${
                              item.concluido
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-slate-100 hover:bg-emerald-100 text-slate-500 hover:text-emerald-700'
                            }`}
                            title="Marcar lembrete como concluído"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            item.origem === 'contrato'
                              ? handleRemoverContrato(item.rawId)
                              : item.origem === 'anotacao'
                              ? handleRemoverAnotacao(item.rawId)
                              : handleRemoverEvento(item.rawId)
                          }
                          className="p-1 rounded-full bg-slate-100 hover:bg-rose-100 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                          title="Dispensar notificação"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Corpo da Notificação iPhone */}
                    <div className="pl-8 space-y-0.5">
                      <h4
                        className={`text-xs font-bold text-slate-900 leading-snug truncate ${
                          item.concluido ? 'line-through opacity-60' : ''
                        }`}
                      >
                        {item.titulo}
                      </h4>
                      <p className="text-[11px] font-semibold text-[#2d5a32] truncate">{item.subtitulo}</p>
                      <p className="text-[11px] text-slate-600 leading-snug line-clamp-2">{item.detalhe}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* COLUNA DIREITA (5 cols): VER ANOTAÇÕES (TÍTULO + PRÉVIA + CLIQUE P/ NOVA PÁGINA) */}
          <div className="lg:col-span-5 bg-[#f4f7f3] rounded-3xl p-5 border border-[#d3e2d1] shadow-xs flex flex-col space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <div className="bg-amber-500 p-2 rounded-xl text-slate-950 shadow-xs">
                  <StickyNote className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[#1c3220] flex items-center gap-2">
                    <span>Ver Anotações</span>
                    <span className="text-[10px] bg-[#2d5a32] text-white px-2 py-0.5 rounded-full font-bold">
                      {anotacoes.length}
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-500">Clique em uma anotação para abrir o texto completo</p>
                </div>
              </div>

              <button
                type="button"
                onClick={abrirModalNovaAnotacao}
                className="p-2 bg-[#2d5a32] hover:bg-[#1f4223] text-white rounded-xl transition cursor-pointer shadow-xs"
                title="Criar nova anotação"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {anotacoes.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6 bg-white rounded-2xl border border-dashed border-slate-300 space-y-2.5">
                <StickyNote className="w-8 h-8 text-amber-500/70" />
                <p className="text-xs font-semibold text-slate-700">Nenhuma anotação criada ainda</p>
                <p className="text-[11px] text-slate-500">
                  Registre observações comerciais, atas rápidas ou lembretes de clientes.
                </p>
                <button
                  type="button"
                  onClick={abrirModalNovaAnotacao}
                  className="mt-1 px-3.5 py-2 bg-[#2d5a32] hover:bg-[#1f4223] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Criar Primeira Anotação</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[345px] overflow-y-auto pr-1">
                {anotacoes.map((anot) => (
                  <div
                    key={anot.id}
                    onClick={() =>
                      setPaginaDetalhe({
                        id: `anot-page-${anot.id}`,
                        rawId: anot.id,
                        origem: 'anotacao',
                        appTitle: 'VOS ANOTAÇÃO',
                        titulo: anot.titulo,
                        subtitulo: anot.condominioNome ? `Condomínio: ${anot.condominioNome}` : 'Anotação Comercial',
                        textoCompleto: anot.texto,
                        tempoLabel: anot.criadoEm
                      })
                    }
                    className="group bg-white hover:bg-amber-50/60 p-3.5 rounded-2xl border border-slate-200 hover:border-amber-400 shadow-2xs transition-all cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h5 className="text-xs font-bold text-[#1c3220] group-hover:text-[#2d5a32] leading-snug line-clamp-1">
                        {anot.titulo}
                      </h5>
                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => abrirModalEditarAnotacao(anot)}
                          className="p-1 text-slate-400 hover:text-[#2d5a32] rounded-lg transition cursor-pointer"
                          title="Editar anotação"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoverAnotacao(anot.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded-lg transition cursor-pointer"
                          title="Excluir anotação"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-2">
                      {anot.texto}
                    </p>
                    <div className="flex items-center justify-between pt-1 text-[10px] text-slate-400 font-medium">
                      <span className="truncate">{anot.condominioNome || 'Geral VOS'}</span>
                      <span className="shrink-0 text-[#2d5a32] font-bold group-hover:underline">
                        Abrir completo →
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 2: AGENDA NO CALENDÁRIO COM NOTIFICAÇÃO                               */}
      {/* ========================================================================= */}
      {abaInterna === 'agenda_calendario' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Coluna Esquerda (5 cols): Calendário Interativo */}
          <div className="lg:col-span-5 bg-[#f2f5f1] border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#1c3220] uppercase tracking-wider">
                {NOMES_MESES[mesCal]} {anoCal}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (mesCal === 0) {
                      setMesCal(11);
                      setAnoCal((a) => a - 1);
                    } else {
                      setMesCal((m) => m - 1);
                    }
                  }}
                  className="p-1.5 bg-white rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (mesCal === 11) {
                      setMesCal(0);
                      setAnoCal((a) => a + 1);
                    } else {
                      setMesCal((m) => m + 1);
                    }
                  }}
                  className="p-1.5 bg-white rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-3">
              <div className="grid grid-cols-7 gap-1 text-center mb-1">
                {DIAS_SEMANA.map((d) => (
                  <span key={d} className="text-[10px] font-bold text-slate-400 uppercase">
                    {d}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {diasDoMes.map((iso, idx) => {
                  if (!iso) return <div key={`empty-${idx}`} className="h-9" />;
                  const diaNumero = Number(iso.split('-')[2]);
                  const selecionado = diaSelecionado === iso;
                  const totalEv = contarEventosNoDia(iso);

                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => setDiaSelecionado(iso)}
                      className={`h-9 rounded-xl flex flex-col items-center justify-center text-xs font-bold transition cursor-pointer border ${
                        selecionado
                          ? 'bg-[#1c3220] text-white border-[#1c3220] shadow-md scale-105'
                          : totalEv > 0
                          ? 'bg-amber-50 text-amber-900 border-amber-300'
                          : 'bg-white hover:bg-slate-100 text-slate-700 border-transparent'
                      }`}
                    >
                      <span>{diaNumero}</span>
                      {totalEv > 0 && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                            selecionado ? 'bg-amber-300' : 'bg-amber-600'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <p className="text-[11px] text-slate-500 text-center">
              Dia selecionado: <strong className="text-[#1c3220]">{diaSelecionado.split('-').reverse().join('/')}</strong>
            </p>
          </div>

          {/* Coluna Direita (7 cols): Formulário para Agendar Lembrete/Notificação no Dia */}
          <div className="lg:col-span-7 space-y-4">
            <form
              onSubmit={handleAdicionarEventoAgenda}
              className="bg-[#f8faf6] border border-slate-200 rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <h4 className="text-xs font-bold text-[#1c3220] uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#2d5a32]" />
                  <span>Agendar Notificação para {diaSelecionado.split('-').reverse().join('/')}</span>
                </h4>
                <span className="text-[10px] bg-[#e8f0e6] text-[#2d5a32] font-bold px-2.5 py-0.5 rounded-full">
                  Aparece na Barra estilo iPhone
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">Título do Alerta / Compromisso *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Vencimento Contrato Elevadores / Assembleia Ordinária"
                    value={tituloEvento}
                    onChange={(e) => setTituloEvento(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 outline-hidden focus:ring-2 focus:ring-[#2d5a32]"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">Categoria</label>
                  <select
                    value={tipoEvento}
                    onChange={(e) => setTipoEvento(e.target.value as EventoAgendaNotificacao['tipo'])}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800"
                  >
                    <option value="Contrato">Contrato</option>
                    <option value="Assembleia">Assembleia</option>
                    <option value="Manutenção">Manutenção</option>
                    <option value="Lembrete">Lembrete</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">Condomínio *</label>
                  <select
                    value={condominioEvento}
                    onChange={(e) => setCondominioEvento(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800"
                  >
                    {condominios.map((c) => (
                      <option key={c.id} value={c.nome}>
                        [{c.id}] {c.nome}
                      </option>
                    ))}
                    <option value="Carteira Geral VOS">Carteira Geral VOS</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">Horário do Alerta</label>
                  <input
                    type="time"
                    value={horarioEvento}
                    onChange={(e) => setHorarioEvento(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">Descrição / Detalhes da Notificação</label>
                <input
                  type="text"
                  placeholder="Ex: Enviar aviso de renovação com 30 dias de antecedência..."
                  value={descricaoEvento}
                  onChange={(e) => setDescricaoEvento(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 outline-hidden focus:ring-2 focus:ring-[#2d5a32]"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-[#2d5a32] hover:bg-[#1f4223] text-white font-bold py-2.5 px-4 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer transition shadow-xs"
              >
                <Bell className="w-4 h-4" />
                <span>Incluir na Agenda & Ativar na Barra de Notificações</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PARA ADICIONAR CONTRATO FORMAL */}
      {modalNovoContrato && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
          <form
            onSubmit={handleAdicionarContrato}
            className="bg-white rounded-2xl p-4 sm:p-6 max-w-md w-full max-h-[90dvh] overflow-y-auto space-y-4 shadow-xl border border-slate-200"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="font-bold text-sm text-[#1c3220]">Cadastrar Contrato para Monitoramento</h4>
              <button
                type="button"
                onClick={() => setModalNovoContrato(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Condomínio *</label>
                <select
                  value={novoCondoId}
                  onChange={(e) => setNovoCondoId(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 font-semibold"
                >
                  {condominios.map((c) => (
                    <option key={c.id} value={c.id}>
                      [{c.id}] {c.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Honorários (R$) *</label>
                  <input
                    type="number"
                    required
                    value={novoValorHon}
                    onChange={(e) => setNovoValorHon(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Vencimento *</label>
                  <input
                    type="date"
                    required
                    value={novaDataVenc}
                    onChange={(e) => setNovaDataVenc(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalNovoContrato(false)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-600 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#2d5a32] text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Salvar Contrato
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL PARA CRIAR / EDITAR ANOTAÇÃO (z-[60] para sempre sobrepor a página de visualização completa) */}
      {modalNovaAnotacao && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-[60] overflow-y-auto">
          <form
            onSubmit={handleSalvarAnotacao}
            className="bg-white rounded-2xl p-4 sm:p-6 max-w-lg w-full max-h-[90dvh] overflow-y-auto space-y-4 shadow-2xl border border-slate-200"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-100 text-amber-800 rounded-xl">
                  <StickyNote className="w-4 h-4" />
                </div>
                <h4 className="font-bold text-sm text-[#1c3220]">
                  {editandoAnotacaoId ? 'Editar Anotação' : 'Criar Nova Anotação'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setModalNovaAnotacao(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Título da Anotação *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Reunião de alinhamento com síndico..."
                  value={tituloAnotacao}
                  onChange={(e) => setTituloAnotacao(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 font-semibold text-slate-900 focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Condomínio (Opcional)</label>
                <select
                  value={condominioAnotacao}
                  onChange={(e) => setCondominioAnotacao(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 font-medium text-slate-800 bg-white focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
                >
                  <option value="">Geral / Sem condomínio específico</option>
                  {condominios.map((c) => (
                    <option key={c.id} value={c.nome}>
                      [{c.id}] {c.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Texto Completo *</label>
                <textarea
                  required
                  rows={6}
                  placeholder="Escreva todos os detalhes da anotação aqui..."
                  value={textoAnotacao}
                  onChange={(e) => setTextoAnotacao(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-slate-800 leading-relaxed focus:ring-2 focus:ring-[#2d5a32] outline-hidden resize-y"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalNovaAnotacao(false)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-[#2d5a32] hover:bg-[#1f4223] text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs"
              >
                {editandoAnotacaoId ? 'Salvar Alterações' : 'Salvar Anotação'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* NOVA PÁGINA DE VISUALIZAÇÃO COMPLETA (NOTIFICAÇÃO OU ANOTAÇÃO) */}
      {paginaDetalhe && (
        <div className="fixed inset-0 z-50 bg-[#f8faf6] overflow-y-auto flex flex-col">
          {/* Barra Superior da Nova Página */}
          <div className="bg-[#1c3220] text-white border-b border-[#2d5a32] sticky top-0 z-10 shadow-md">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setPaginaDetalhe(null)}
                className="px-3.5 py-2 bg-[#142618] hover:bg-[#244528] text-emerald-100 border border-emerald-700/60 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar para Vendas e Anotações</span>
              </button>

              <div className="flex items-center gap-2">
                {paginaDetalhe.origem === 'anotacao' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const anot = anotacoes.find((a) => a.id === paginaDetalhe.rawId);
                        if (anot) abrirModalEditarAnotacao(anot);
                      }}
                      className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoverAnotacao(paginaDetalhe.rawId)}
                      className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Excluir</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Conteúdo Principal da Nova Página */}
          <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 flex-1">
            <article className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-10 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-5">
                <div className="flex items-center gap-2.5">
                  <span className="p-2.5 rounded-2xl bg-[#1c3220] text-amber-300 shadow-xs">
                    {paginaDetalhe.origem === 'anotacao' ? (
                      <StickyNote className="w-5 h-5" />
                    ) : paginaDetalhe.origem === 'contrato' ? (
                      <FileText className="w-5 h-5" />
                    ) : (
                      <Bell className="w-5 h-5" />
                    )}
                  </span>
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#2d5a32] block">
                      {paginaDetalhe.appTitle}
                    </span>
                    <span className="text-xs text-slate-500 font-medium">{paginaDetalhe.subtitulo}</span>
                  </div>
                </div>

                <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1.5 rounded-full flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#2d5a32]" />
                  <span>{paginaDetalhe.tempoLabel}</span>
                </span>
              </div>

              <div className="space-y-4">
                <h1 className="text-2xl sm:text-3xl font-black text-[#1c3220] leading-tight">
                  {paginaDetalhe.titulo}
                </h1>

                <div className="bg-[#f8faf6] border border-slate-200/80 rounded-2xl p-6 text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                  {paginaDetalhe.textoCompleto}
                </div>
              </div>
            </article>
          </div>
        </div>
      )}
    </div>
  );
};
