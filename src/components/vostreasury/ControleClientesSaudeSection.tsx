import React, { useState, useEffect, useMemo } from 'react';
import { Condominio, ChamadoBot, Plano } from '../../types';
import { formatarMoeda } from '../../utils/pricingEngine';
import {
  subscribeToCollection,
  saveDocumentToFirestore,
  deleteDocumentFromFirestore
} from '../../lib/firebase';
import {
  Users,
  DollarSign,
  MessageSquare,
  Smartphone,
  Plus,
  Search,
  Edit3,
  Trash2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Receipt,
  X,
  Building2,
  Calendar,
  Save
} from 'lucide-react';

export interface CobrancaClienteItem {
  id: string;
  mesReferencia: string;
  dataVencimento: string;
  valor: number;
  status: 'Pago' | 'Pendente' | 'Atrasado';
  dataPagamento?: string;
  observacao?: string;
}

export interface ControleClienteSaude {
  id: string;
  condominioId: string;
  nomeCliente: string;
  cnpj?: string;
  planoCobrado: string;
  valorMensalidade: number;
  acessosWppManual: number;
  mensagensEnviadasManual: number;
  historicoCobrancas: CobrancaClienteItem[];
  atualizadoEm?: string;
}

interface Props {
  condominios: Condominio[];
}

const PLANOS_OPCOES: Plano[] = ['Vos Essencial', 'Vos Pulse', 'Vos 360', 'Vos Starter'];
const CUSTO_ESTIMADO_MSG_META = 0.035; // ~R$ 0,035 por mensagem utilitária (Meta Brasil)

export const ControleClientesSaudeSection: React.FC<Props> = ({ condominios }) => {
  // Registros salvos no Firestore (controleClientesSaude) + cache local
  const [registros, setRegistros] = useState<ControleClienteSaude[]>(() => {
    try {
      const saved = localStorage.getItem('vos_controle_clientes_saude');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  // Chamados reais do Chatbot para contagem automática de acessos e disparos no WhatsApp
  const [chamadosBot, setChamadosBot] = useState<ChamadoBot[]>([]);

  useEffect(() => {
    const unsubReg = subscribeToCollection<ControleClienteSaude>(
      'controleClientesSaude',
      (data) => {
        setRegistros(data);
        try {
          localStorage.setItem('vos_controle_clientes_saude', JSON.stringify(data));
        } catch {}
      },
      []
    );
    const unsubBot = subscribeToCollection<ChamadoBot>('chamadosBot', (data) => setChamadosBot(data), []);
    return () => {
      unsubReg();
      unsubBot();
    };
  }, []);

  const [busca, setBusca] = useState('');
  const [filtroPlano, setFiltroPlano] = useState('todos');

  // Modal de Editar / Cadastrar Controle do Cliente
  const [modalCliente, setModalCliente] = useState<ControleClienteSaude | null>(null);
  const [isNovoCliente, setIsNovoCliente] = useState(false);

  // Modal de Histórico de Cobranças do Cliente
  const [clienteCobrancasAtivoId, setClienteCobrancasAtivoId] = useState<string | null>(null);
  const [novaCobrancaMes, setNovaCobrancaMes] = useState(() => {
    const d = new Date();
    const meses = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    return `${meses[d.getMonth()]}/${d.getFullYear()}`;
  });
  const [novaCobrancaVenc, setNovaCobrancaVenc] = useState(() => new Date().toISOString().split('T')[0]);
  const [novaCobrancaValor, setNovaCobrancaValor] = useState('');
  const [novaCobrancaStatus, setNovaCobrancaStatus] = useState<'Pago' | 'Pendente' | 'Atrasado'>('Pendente');
  const [novaCobrancaObs, setNovaCobrancaObs] = useState('');

  // Consolida condomínios cadastrados no sistema + registros salvos no controleClientesSaude
  const listaConsolidada = useMemo(() => {
    const mapa = new Map<string, ControleClienteSaude>();

    // Primeiro carrega os condomínios reais da base como estrutura inicial (sem sobrescrever registros já salvos)
    condominios.forEach((c) => {
      const regExistente = registros.find(
        (r) => r.condominioId === c.id || r.id === `CTRL-${c.id}`
      );
      if (regExistente) {
        mapa.set(regExistente.id, regExistente);
      } else {
        const valorBase = Number(c.valorFinal) || Number(c.valorMensalidade) || 0;
        mapa.set(`CTRL-${c.id}`, {
          id: `CTRL-${c.id}`,
          condominioId: c.id,
          nomeCliente: c.nome,
          cnpj: c.cnpj,
          planoCobrado: c.plano || 'Vos Essencial',
          valorMensalidade: valorBase,
          acessosWppManual: 0,
          mensagensEnviadasManual: 0,
          historicoCobrancas: []
        });
      }
    });

    // Inclui também quaisquer clientes cadastrados manualmente fora da tabela de condomínios
    registros.forEach((r) => {
      if (!mapa.has(r.id)) {
        mapa.set(r.id, r);
      }
    });

    return Array.from(mapa.values());
  }, [condominios, registros]);

  // Calcula métricas automáticas do WhatsApp por condomínio a partir de chamadosBot
  const metricasBotPorCondo = useMemo(() => {
    const map: Record<string, { acessos: number; mensagens: number }> = {};
    chamadosBot.forEach((ch) => {
      const key = ch.condominioId || 'GERAL';
      if (!map[key]) map[key] = { acessos: 0, mensagens: 0 };
      map[key].acessos += 1;
      // Cada atendimento gera pelo menos 2 mensagens (menu + confirmação) + 1 se notificou destino
      map[key].mensagens += ch.notificacaoWppEnviada ? 3 : 2;
    });
    return map;
  }, [chamadosBot]);

  const getMetricasCliente = (item: ControleClienteSaude) => {
    const auto = metricasBotPorCondo[item.condominioId] || { acessos: 0, mensagens: 0 };
    const totalAcessos = auto.acessos + (Number(item.acessosWppManual) || 0);
    const totalMensagens = auto.mensagens + (Number(item.mensagensEnviadasManual) || 0);
    const custoEstimadoMeta = totalMensagens * CUSTO_ESTIMADO_MSG_META;
    const totalPago = (item.historicoCobrancas || [])
      .filter((c) => c.status === 'Pago')
      .reduce((acc, c) => acc + (Number(c.valor) || 0), 0);
    const totalPendente = (item.historicoCobrancas || [])
      .filter((c) => c.status !== 'Pago')
      .reduce((acc, c) => acc + (Number(c.valor) || 0), 0);

    return {
      acessosAuto: auto.acessos,
      mensagensAuto: auto.mensagens,
      totalAcessos,
      totalMensagens,
      custoEstimadoMeta,
      totalPago,
      totalPendente
    };
  };

  const listaFiltrada = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return listaConsolidada.filter((item) => {
      const matchBusca =
        !q ||
        item.nomeCliente.toLowerCase().includes(q) ||
        (item.cnpj || '').toLowerCase().includes(q) ||
        item.planoCobrado.toLowerCase().includes(q);
      const matchPlano = filtroPlano === 'todos' || item.planoCobrado === filtroPlano;
      return matchBusca && matchPlano;
    });
  }, [listaConsolidada, busca, filtroPlano]);

  // Totais gerais dos KPIs
  const kpis = useMemo(() => {
    let mrrTotal = 0;
    let totalAcessosWpp = 0;
    let totalMensagensWpp = 0;

    listaConsolidada.forEach((item) => {
      mrrTotal += Number(item.valorMensalidade) || 0;
      const m = getMetricasCliente(item);
      totalAcessosWpp += m.totalAcessos;
      totalMensagensWpp += m.totalMensagens;
    });

    return {
      totalClientes: listaConsolidada.length,
      mrrTotal,
      totalAcessosWpp,
      totalMensagensWpp,
      custoTotalMeta: totalMensagensWpp * CUSTO_ESTIMADO_MSG_META
    };
  }, [listaConsolidada, metricasBotPorCondo]);

  const persistirRegistro = async (item: ControleClienteSaude) => {
    const atualizado: ControleClienteSaude = {
      ...item,
      atualizadoEm: new Date().toLocaleString('pt-BR')
    };
    setRegistros((prev) => {
      const existe = prev.some((r) => r.id === atualizado.id);
      const next = existe
        ? prev.map((r) => (r.id === atualizado.id ? atualizado : r))
        : [atualizado, ...prev];
      try {
        localStorage.setItem('vos_controle_clientes_saude', JSON.stringify(next));
      } catch {}
      return next;
    });
    await saveDocumentToFirestore('controleClientesSaude', atualizado);
  };

  const handleSalvarModalCliente = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalCliente || !modalCliente.nomeCliente.trim()) return;
    await persistirRegistro(modalCliente);
    setModalCliente(null);
    setIsNovoCliente(false);
  };

  const handleExcluirRegistro = async (item: ControleClienteSaude) => {
    if (!window.confirm(`Deseja remover o registro de controle de "${item.nomeCliente}"?`)) return;
    setRegistros((prev) => {
      const next = prev.filter((r) => r.id !== item.id);
      try {
        localStorage.setItem('vos_controle_clientes_saude', JSON.stringify(next));
      } catch {}
      return next;
    });
    await deleteDocumentFromFirestore('controleClientesSaude', item.id);
  };

  const clienteCobrancasAtivo = useMemo(
    () => listaConsolidada.find((c) => c.id === clienteCobrancasAtivoId) || null,
    [listaConsolidada, clienteCobrancasAtivoId]
  );

  const handleAbrirHistoricoCobrancas = (item: ControleClienteSaude) => {
    setClienteCobrancasAtivoId(item.id);
    setNovaCobrancaValor(item.valorMensalidade > 0 ? String(item.valorMensalidade) : '');
    setNovaCobrancaStatus('Pendente');
    setNovaCobrancaObs('');
  };

  const handleAdicionarCobranca = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clienteCobrancasAtivo) return;
    const valorNum = parseFloat(novaCobrancaValor.replace(',', '.')) || 0;
    if (valorNum <= 0) return;

    const nova: CobrancaClienteItem = {
      id: `COB-${Date.now().toString().slice(-6)}`,
      mesReferencia: novaCobrancaMes.trim() || 'Mês Atual',
      dataVencimento: novaCobrancaVenc,
      valor: valorNum,
      status: novaCobrancaStatus,
      ...(novaCobrancaStatus === 'Pago' ? { dataPagamento: new Date().toISOString().split('T')[0] } : {}),
      ...(novaCobrancaObs.trim() ? { observacao: novaCobrancaObs.trim() } : {})
    };

    const atualizado: ControleClienteSaude = {
      ...clienteCobrancasAtivo,
      historicoCobrancas: [nova, ...(clienteCobrancasAtivo.historicoCobrancas || [])]
    };
    await persistirRegistro(atualizado);
    setNovaCobrancaObs('');
  };

  const handleAlterarStatusCobranca = async (
    cliente: ControleClienteSaude,
    cobrancaId: string,
    novoStatus: 'Pago' | 'Pendente' | 'Atrasado'
  ) => {
    const atualizado: ControleClienteSaude = {
      ...cliente,
      historicoCobrancas: (cliente.historicoCobrancas || []).map((c) =>
        c.id === cobrancaId
          ? {
              ...c,
              status: novoStatus,
              dataPagamento: novoStatus === 'Pago' ? new Date().toISOString().split('T')[0] : undefined
            }
          : c
      )
    };
    await persistirRegistro(atualizado);
  };

  const handleRemoverCobranca = async (cliente: ControleClienteSaude, cobrancaId: string) => {
    const atualizado: ControleClienteSaude = {
      ...cliente,
      historicoCobrancas: (cliente.historicoCobrancas || []).filter((c) => c.id !== cobrancaId)
    };
    await persistirRegistro(atualizado);
  };

  const abrirModalNovoCliente = () => {
    setIsNovoCliente(true);
    setModalCliente({
      id: `CTRL-${Date.now().toString().slice(-6)}`,
      condominioId: '',
      nomeCliente: '',
      cnpj: '',
      planoCobrado: 'Vos Essencial',
      valorMensalidade: 0,
      acessosWppManual: 0,
      mensagensEnviadasManual: 0,
      historicoCobrancas: []
    });
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#1c3220] flex items-center gap-2">
            <Users className="w-5 h-5 text-[#2d5a32]" />
            <span>Controle de Clientes — Planos, WhatsApp & Cobranças</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Acompanhe planos cobrados, mensalidades, acessos ao WhatsApp, mensagens enviadas e o histórico de cobranças de cada cliente.
          </p>
        </div>

        <button
          type="button"
          onClick={abrirModalNovoCliente}
          className="bg-[#2d5a32] hover:bg-[#1f4223] text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-xs transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Adicionar Cliente</span>
        </button>
      </div>

      {/* 4 Cards KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Clientes Ativos</span>
            <Building2 className="w-4 h-4 text-[#2d5a32]" />
          </div>
          <p className="text-2xl font-black text-[#1c3220] font-mono">{kpis.totalClientes}</p>
          <p className="text-[11px] text-slate-500">Sincronizados com a base de condomínios</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-emerald-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">Mensalidades (MRR)</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-emerald-800 font-mono">{formatarMoeda(kpis.mrrTotal)}</p>
          <p className="text-[11px] text-slate-500">Soma das mensalidades mensais</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Acessos ao WhatsApp</span>
            <Smartphone className="w-4 h-4 text-[#2d5a32]" />
          </div>
          <p className="text-2xl font-black text-[#1c3220] font-mono">{kpis.totalAcessosWpp}</p>
          <p className="text-[11px] text-slate-500">Interações registradas no Bot + manual</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Mensagens Enviadas Wpp</span>
            <MessageSquare className="w-4 h-4 text-[#2d5a32]" />
          </div>
          <p className="text-2xl font-black text-[#1c3220] font-mono">{kpis.totalMensagensWpp}</p>
          <p className="text-[11px] text-slate-500">
            Custo est. Meta: <strong className="text-slate-700">{formatarMoeda(kpis.custoTotalMeta)}</strong>
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Buscar cliente por nome, CNPJ ou plano..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-500 shrink-0">Plano:</span>
          <select
            value={filtroPlano}
            onChange={(e) => setFiltroPlano(e.target.value)}
            className="flex-1 sm:flex-none px-3 py-2 border border-slate-300 rounded-xl font-semibold bg-slate-50 text-slate-800"
          >
            <option value="todos">Todos os Planos</option>
            {PLANOS_OPCOES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tabela Responsiva de Controle de Clientes */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabela de controle de clientes">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-[#1c3220] text-white font-bold text-[11px] uppercase tracking-wider">
              <tr>
                <th className="p-3.5">Cliente / Condomínio</th>
                <th className="p-3.5">Plano Cobrado</th>
                <th className="p-3.5 text-right">Mensalidade</th>
                <th className="p-3.5 text-center">Acessos Wpp</th>
                <th className="p-3.5 text-center">Msgs Enviadas</th>
                <th className="p-3.5">Histórico de Cobranças</th>
                <th className="p-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {listaFiltrada.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    Nenhum cliente encontrado com os filtros atuais.
                  </td>
                </tr>
              ) : (
                listaFiltrada.map((item) => {
                  const m = getMetricasCliente(item);
                  const qtdCobrancas = item.historicoCobrancas?.length || 0;
                  const qtdPendentes = (item.historicoCobrancas || []).filter((c) => c.status !== 'Pago').length;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3.5">
                        <p className="font-bold text-[#1c3220]">{item.nomeCliente}</p>
                        {item.cnpj && <p className="text-[10px] font-mono text-slate-400">{item.cnpj}</p>}
                      </td>

                      <td className="p-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#e8f0e6] text-[#2d5a32] border border-emerald-200">
                          {item.planoCobrado}
                        </span>
                      </td>

                      <td className="p-3.5 text-right font-mono font-black text-emerald-800 whitespace-nowrap">
                        {formatarMoeda(item.valorMensalidade || 0)}
                      </td>

                      <td className="p-3.5 text-center whitespace-nowrap">
                        <span className="font-mono font-bold text-slate-900 text-sm">{m.totalAcessos}</span>
                        {m.acessosAuto > 0 && (
                          <span className="block text-[10px] text-emerald-700 font-semibold">
                            ({m.acessosAuto} auto Bot)
                          </span>
                        )}
                      </td>

                      <td className="p-3.5 text-center whitespace-nowrap">
                        <span className="font-mono font-bold text-slate-900 text-sm">{m.totalMensagens}</span>
                        <span className="block text-[10px] text-slate-400 font-mono">
                          ~{formatarMoeda(m.custoEstimadoMeta)}
                        </span>
                      </td>

                      <td className="p-3.5">
                        <button
                          type="button"
                          onClick={() => handleAbrirHistoricoCobrancas(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-[#e8f0e6] text-slate-800 hover:text-[#1c3220] border border-slate-200 font-bold text-[11px] cursor-pointer transition"
                        >
                          <Receipt className="w-3.5 h-3.5 text-[#2d5a32]" />
                          <span>
                            {qtdCobrancas === 0
                              ? 'Lançar Cobranças'
                              : `${qtdCobrancas} ${qtdCobrancas === 1 ? 'cobrança' : 'cobranças'}`}
                          </span>
                          {qtdPendentes > 0 && (
                            <span className="bg-amber-500 text-white text-[10px] px-1.5 py-0.2 rounded-full">
                              {qtdPendentes} pend.
                            </span>
                          )}
                        </button>
                      </td>

                      <td className="p-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setIsNovoCliente(false);
                              setModalCliente({ ...item });
                            }}
                            className="p-2 rounded-lg text-slate-500 hover:text-[#2d5a32] hover:bg-emerald-50 cursor-pointer transition"
                            title="Editar plano, mensalidade e métricas Wpp"
                            aria-label="Editar cliente"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExcluirRegistro(item)}
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition"
                            title="Remover controle"
                            aria-label="Remover controle"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: EDITAR / ADICIONAR CONTROLE DO CLIENTE */}
      {modalCliente && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleSalvarModalCliente}
            className="bg-white rounded-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-base text-[#1c3220] flex items-center gap-2">
                <Users className="w-5 h-5 text-[#2d5a32]" />
                <span>{isNovoCliente ? 'Adicionar Cliente ao Controle' : 'Editar Controle do Cliente'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setModalCliente(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                aria-label="Fechar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nome do Cliente / Condomínio *</label>
                <input
                  type="text"
                  required
                  value={modalCliente.nomeCliente}
                  onChange={(e) => setModalCliente({ ...modalCliente, nomeCliente: e.target.value })}
                  placeholder="Ex: Residencial Cabral Cruz"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Plano Cobrado *</label>
                  <select
                    value={modalCliente.planoCobrado}
                    onChange={(e) => setModalCliente({ ...modalCliente, planoCobrado: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold text-[#1c3220] bg-white focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
                  >
                    {PLANOS_OPCOES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                    <option value="Personalizado">Personalizado</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Valor da Mensalidade (R$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={modalCliente.valorMensalidade === 0 ? '' : modalCliente.valorMensalidade}
                    onChange={(e) =>
                      setModalCliente({
                        ...modalCliente,
                        valorMensalidade: parseFloat(e.target.value) || 0
                      })
                    }
                    placeholder="0,00"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono font-bold text-slate-900 focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#f4f7f2] p-3.5 rounded-xl border border-slate-200">
                <div>
                  <label className="block font-bold text-[#1c3220] mb-1">Acessos ao WhatsApp (Extra / Manual)</label>
                  <input
                    type="number"
                    min="0"
                    value={modalCliente.acessosWppManual === 0 ? '' : modalCliente.acessosWppManual}
                    onChange={(e) =>
                      setModalCliente({
                        ...modalCliente,
                        acessosWppManual: parseInt(e.target.value, 10) || 0
                      })
                    }
                    placeholder="0"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono font-bold bg-white text-slate-900 focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">Soma aos acessos automáticos do Bot.</p>
                </div>

                <div>
                  <label className="block font-bold text-[#1c3220] mb-1">Msgs Enviadas Wpp (Extra / Manual)</label>
                  <input
                    type="number"
                    min="0"
                    value={modalCliente.mensagensEnviadasManual === 0 ? '' : modalCliente.mensagensEnviadasManual}
                    onChange={(e) =>
                      setModalCliente({
                        ...modalCliente,
                        mensagensEnviadasManual: parseInt(e.target.value, 10) || 0
                      })
                    }
                    placeholder="0"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono font-bold bg-white text-slate-900 focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">Soma às mensagens disparadas pelo Bot.</p>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalCliente(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-[#2d5a32] hover:bg-[#1f4223] text-white font-bold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Salvar Controle</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: HISTÓRICO DE COBRANÇAS DO CLIENTE */}
      {clienteCobrancasAtivo && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90dvh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-5 text-xs">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3 gap-3">
              <div>
                <h3 className="font-bold text-base text-[#1c3220] flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-[#2d5a32]" />
                  <span>Histórico de Cobranças — {clienteCobrancasAtivo.nomeCliente}</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Plano: <strong>{clienteCobrancasAtivo.planoCobrado}</strong> • Mensalidade atual:{' '}
                  <strong className="text-emerald-800">{formatarMoeda(clienteCobrancasAtivo.valorMensalidade)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClienteCobrancasAtivoId(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                aria-label="Fechar histórico de cobranças"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Formulário: Registrar Nova Cobrança */}
            <form onSubmit={handleAdicionarCobranca} className="bg-[#f4f7f2] p-4 rounded-2xl border border-slate-200 space-y-3">
              <h4 className="font-bold text-[#1c3220] text-xs flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[#2d5a32]" />
                <span>Lançar Nova Cobrança no Histórico</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">Mês / Ref *</label>
                  <input
                    type="text"
                    required
                    value={novaCobrancaMes}
                    onChange={(e) => setNovaCobrancaMes(e.target.value)}
                    placeholder="Ex: Nov/2026"
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-xl font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">Vencimento *</label>
                  <input
                    type="date"
                    required
                    value={novaCobrancaVenc}
                    onChange={(e) => setNovaCobrancaVenc(e.target.value)}
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">Valor (R$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={novaCobrancaValor}
                    onChange={(e) => setNovaCobrancaValor(e.target.value)}
                    placeholder="0,00"
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-xl font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">Status *</label>
                  <select
                    value={novaCobrancaStatus}
                    onChange={(e) => setNovaCobrancaStatus(e.target.value as 'Pago' | 'Pendente' | 'Atrasado')}
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-xl font-bold"
                  >
                    <option value="Pendente">Pendente</option>
                    <option value="Pago">Pago</option>
                    <option value="Atrasado">Atrasado</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={novaCobrancaObs}
                  onChange={(e) => setNovaCobrancaObs(e.target.value)}
                  placeholder="Observação opcional (ex: Boleto enviado, PIX recebido, reajuste anual...)"
                  className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-xl"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#2d5a32] hover:bg-[#1f4223] text-white font-bold rounded-xl shadow-xs cursor-pointer shrink-0"
                >
                  + Registrar Cobrança
                </button>
              </div>
            </form>

            {/* Lista do Histórico de Cobranças */}
            <div className="space-y-2.5">
              {(clienteCobrancasAtivo.historicoCobrancas || []).length === 0 ? (
                <div className="p-6 text-center text-slate-400 border border-dashed border-slate-300 rounded-2xl">
                  Nenhuma cobrança registrada para este cliente ainda.
                </div>
              ) : (
                (clienteCobrancasAtivo.historicoCobrancas || []).map((cob) => (
                  <div
                    key={cob.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#1c3220] text-sm">{cob.mesReferencia}</span>
                        <span className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                          <Calendar className="w-3 h-3" /> Venc: {cob.dataVencimento}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            cob.status === 'Pago'
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                              : cob.status === 'Atrasado'
                              ? 'bg-rose-100 text-rose-800 border-rose-200'
                              : 'bg-amber-100 text-amber-900 border-amber-300'
                          }`}
                        >
                          {cob.status === 'Pago' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : cob.status === 'Atrasado' ? (
                            <AlertTriangle className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          <span>{cob.status}</span>
                        </span>
                      </div>
                      {cob.observacao && <p className="text-[11px] text-slate-500">{cob.observacao}</p>}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2">
                      <span className="font-mono font-black text-sm text-slate-900">
                        {formatarMoeda(cob.valor)}
                      </span>
                      {cob.status !== 'Pago' ? (
                        <button
                          type="button"
                          onClick={() => handleAlterarStatusCobranca(clienteCobrancasAtivo, cob.id, 'Pago')}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-[10px] cursor-pointer"
                        >
                          Marcar Pago
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleAlterarStatusCobranca(clienteCobrancasAtivo, cob.id, 'Pendente')}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold rounded-lg text-[10px] cursor-pointer"
                        >
                          Reabrir
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoverCobranca(clienteCobrancasAtivo, cob.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                        title="Remover cobrança"
                        aria-label="Remover cobrança"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
