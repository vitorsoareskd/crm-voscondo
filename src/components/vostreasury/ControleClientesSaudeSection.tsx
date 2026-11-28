import React, { useState, useEffect, useMemo } from 'react';
import { Condominio, ChamadoBot, Plano } from '../../types';
import { formatarMoeda, calcularMensalidade } from '../../utils/pricingEngine';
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
  Save,
  Lock,
  Unlock,
  Coins,
  ArrowLeft,
  ShieldAlert,
  ShoppingCart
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

export interface CompraTokenItem {
  id: string;
  data: string;
  quantidadeTokens: number;
  mensagensEquivalentes: number;
  valorTotal: number;
}

export interface ControleClienteSaude {
  id: string;
  condominioId: string;
  nomeCliente: string;
  cnpj?: string;
  planoCobrado: string;
  valorMensalidade: number;
  // Módulo WhatsApp (R$ 49,90/mês) + Trava + Tokens (1 token = 100 msgs • R$ 7,50)
  wppAtivo?: boolean;
  wppMensalidade?: number;
  wppBloqueado?: boolean;
  travarAoZerarTokens?: boolean;
  tokensComprados?: number;
  mensagensApiDisparadas?: number;
  acessosApiWpp?: number;
  acessosWppManual: number;
  mensagensEnviadasManual: number;
  historicoCobrancas: CobrancaClienteItem[];
  historicoTokens?: CompraTokenItem[];
  atualizadoEm?: string;
}

interface Props {
  condominios: Condominio[];
}

const PLANOS_OPCOES: Plano[] = ['Vos Essencial', 'Vos Pulse', 'Vos 360', 'Vos Starter'];
const VALOR_MENSAL_WPP = 49.9;
const MSGS_POR_TOKEN = 100;
const VALOR_POR_TOKEN = 7.5;
const CUSTO_ESTIMADO_MSG_META = 0.035; // ~R$ 0,035 por mensagem utilitária (Meta Brasil)

export const ControleClientesSaudeSection: React.FC<Props> = ({ condominios }) => {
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

  // Aba dedicada do Cliente selecionado
  const [clienteAbaAtivaId, setClienteAbaAtivaId] = useState<string | null>(null);
  const [qtdTokensCustom, setQtdTokensCustom] = useState<string>('1');
  const [lancarCobrancaAoComprar, setLancarCobrancaAoComprar] = useState<boolean>(true);

  // Modal de Cadastro/Edição rápida de Cliente
  const [modalCliente, setModalCliente] = useState<ControleClienteSaude | null>(null);
  const [isNovoCliente, setIsNovoCliente] = useState(false);

  // Formulário de Nova Cobrança (dentro da aba do cliente)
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

    condominios.forEach((c) => {
      const valorCalculadoPlano = calcularMensalidade(
        Math.max(1, Number(c.unidades) || 1),
        c.complexidade || 'Tranquilo',
        c.plano || 'Vos Essencial',
        Number(c.fatorAjuste) || 1.0
      ).valorFinal;
      const valorBase =
        Number(c.mensalidadeCalculada) > 0 ? Number(c.mensalidadeCalculada) : valorCalculadoPlano;

      const regExistente = registros.find(
        (r) => r.condominioId === c.id || r.id === `CTRL-${c.id}`
      );
      if (regExistente) {
        mapa.set(regExistente.id, {
          ...regExistente,
          valorMensalidade:
            Number(regExistente.valorMensalidade) > 0 ? regExistente.valorMensalidade : valorBase
        });
      } else {
        mapa.set(`CTRL-${c.id}`, {
          id: `CTRL-${c.id}`,
          condominioId: c.id,
          nomeCliente: c.nome,
          cnpj: c.cnpj,
          planoCobrado: c.plano || 'Vos Essencial',
          valorMensalidade: valorBase,
          wppAtivo: Boolean(c.possuiWpp),
          wppMensalidade: VALOR_MENSAL_WPP,
          wppBloqueado: false,
          travarAoZerarTokens: true,
          tokensComprados: Number(c.tokensContratados) || 0,
          mensagensApiDisparadas: 0,
          acessosApiWpp: 0,
          acessosWppManual: 0,
          mensagensEnviadasManual: 0,
          historicoCobrancas: [],
          historicoTokens: []
        });
      }
    });

    registros.forEach((r) => {
      if (!mapa.has(r.id)) {
        mapa.set(r.id, r);
      }
    });

    return Array.from(mapa.values());
  }, [condominios, registros]);

  // Fallback de contagem a partir de chamadosBot caso a Cloud Function ainda não tenha incrementado
  const metricasBotPorCondo = useMemo(() => {
    const map: Record<string, { acessos: number; mensagens: number }> = {};
    chamadosBot.forEach((ch) => {
      const key = ch.condominioId || 'GERAL';
      if (!map[key]) map[key] = { acessos: 0, mensagens: 0 };
      map[key].acessos += 1;
      map[key].mensagens += ch.notificacaoWppEnviada ? 3 : 2;
    });
    return map;
  }, [chamadosBot]);

  const getMetricasCliente = (item: ControleClienteSaude) => {
    const autoBot = metricasBotPorCondo[item.condominioId] || { acessos: 0, mensagens: 0 };
    const acessosApi = Math.max(Number(item.acessosApiWpp) || 0, autoBot.acessos);
    const msgsApi = Math.max(Number(item.mensagensApiDisparadas) || 0, autoBot.mensagens);

    const totalAcessos = acessosApi + (Number(item.acessosWppManual) || 0);
    const totalMensagens = msgsApi + (Number(item.mensagensEnviadasManual) || 0);

    const tokensComprados = Number(item.tokensComprados) || 0;
    const franquiaMensagens = tokensComprados * MSGS_POR_TOKEN;
    const saldoMensagens = Math.max(0, franquiaMensagens - totalMensagens);
    const percentualUso =
      franquiaMensagens > 0 ? Math.min(100, Math.round((totalMensagens / franquiaMensagens) * 100)) : 0;

    const valorWppMensal = item.wppAtivo ? Number(item.wppMensalidade ?? VALOR_MENSAL_WPP) : 0;
    const totalMensalCliente = (Number(item.valorMensalidade) || 0) + valorWppMensal;
    const receitaTokens = tokensComprados * VALOR_POR_TOKEN;
    const custoApiMeta = totalMensagens * CUSTO_ESTIMADO_MSG_META;
    const margemWpp = valorWppMensal + receitaTokens - custoApiMeta;

    const travadoPorSaldo =
      Boolean(item.travarAoZerarTokens) &&
      ((franquiaMensagens > 0 && totalMensagens >= franquiaMensagens) ||
        (Boolean(item.wppAtivo) && franquiaMensagens === 0));
    const estaTravado = Boolean(item.wppBloqueado) || travadoPorSaldo;

    return {
      acessosApi,
      msgsApi,
      totalAcessos,
      totalMensagens,
      tokensComprados,
      franquiaMensagens,
      saldoMensagens,
      percentualUso,
      valorWppMensal,
      totalMensalCliente,
      receitaTokens,
      custoApiMeta,
      margemWpp,
      travadoPorSaldo,
      estaTravado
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

  const kpis = useMemo(() => {
    let mrrTotal = 0;
    let totalAcessosWpp = 0;
    let totalMensagensWpp = 0;
    let receitaTokensTotal = 0;
    let clientesWppAtivo = 0;
    let clientesTravados = 0;

    listaConsolidada.forEach((item) => {
      const m = getMetricasCliente(item);
      mrrTotal += m.totalMensalCliente;
      totalAcessosWpp += m.totalAcessos;
      totalMensagensWpp += m.totalMensagens;
      receitaTokensTotal += m.receitaTokens;
      if (item.wppAtivo) clientesWppAtivo += 1;
      if (m.estaTravado) clientesTravados += 1;
    });

    return {
      totalClientes: listaConsolidada.length,
      mrrTotal,
      totalAcessosWpp,
      totalMensagensWpp,
      receitaTokensTotal,
      clientesWppAtivo,
      clientesTravados,
      custoTotalMeta: totalMensagensWpp * CUSTO_ESTIMADO_MSG_META
    };
  }, [listaConsolidada, metricasBotPorCondo]);

  const persistirRegistro = async (item: ControleClienteSaude) => {
    const atualizado: ControleClienteSaude = {
      ...item,
      wppMensalidade: item.wppMensalidade ?? VALOR_MENSAL_WPP,
      tokensComprados: Number(item.tokensComprados) || 0,
      mensagensApiDisparadas: Number(item.mensagensApiDisparadas) || 0,
      acessosApiWpp: Number(item.acessosApiWpp) || 0,
      acessosWppManual: Number(item.acessosWppManual) || 0,
      mensagensEnviadasManual: Number(item.mensagensEnviadasManual) || 0,
      historicoCobrancas: item.historicoCobrancas || [],
      historicoTokens: item.historicoTokens || [],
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
    if (clienteAbaAtivaId === item.id) setClienteAbaAtivaId(null);
    await deleteDocumentFromFirestore('controleClientesSaude', item.id);
  };

  const clienteAtivo = useMemo(
    () => listaConsolidada.find((c) => c.id === clienteAbaAtivaId) || null,
    [listaConsolidada, clienteAbaAtivaId]
  );

  const abrirAbaCliente = (item: ControleClienteSaude) => {
    const m = getMetricasCliente(item);
    setClienteAbaAtivaId(item.id);
    setNovaCobrancaValor(m.totalMensalCliente > 0 ? m.totalMensalCliente.toFixed(2) : '');
    setNovaCobrancaStatus('Pendente');
    setNovaCobrancaObs('');
  };

  // Ativar / Desativar Barra do WhatsApp (R$ 49,90/mês)
  const handleToggleWppAtivo = async (cliente: ControleClienteSaude) => {
    const proximoEstado = !cliente.wppAtivo;
    const cobrancas = [...(cliente.historicoCobrancas || [])];

    if (proximoEstado && lancarCobrancaAoComprar) {
      cobrancas.unshift({
        id: `COB-${Date.now().toString().slice(-6)}`,
        mesReferencia: novaCobrancaMes,
        dataVencimento: novaCobrancaVenc,
        valor: VALOR_MENSAL_WPP,
        status: 'Pendente',
        observacao: 'Ativação Módulo WhatsApp API (R$ 49,90/mês)'
      });
    }

    await persistirRegistro({
      ...cliente,
      wppAtivo: proximoEstado,
      wppMensalidade: VALOR_MENSAL_WPP,
      historicoCobrancas: cobrancas
    });
  };

  // Comprar Pacote de Tokens (1 token = 100 msgs • R$ 7,50 cada)
  const handleComprarTokens = async (cliente: ControleClienteSaude, quantidade: number) => {
    if (quantidade <= 0) return;
    const valorCompra = quantidade * VALOR_POR_TOKEN;
    const mensagensAdicionadas = quantidade * MSGS_POR_TOKEN;
    const compraItem: CompraTokenItem = {
      id: `TKN-${Date.now().toString().slice(-6)}`,
      data: new Date().toLocaleString('pt-BR'),
      quantidadeTokens: quantidade,
      mensagensEquivalentes: mensagensAdicionadas,
      valorTotal: valorCompra
    };

    const cobrancas = [...(cliente.historicoCobrancas || [])];
    if (lancarCobrancaAoComprar) {
      cobrancas.unshift({
        id: `COB-${Date.now().toString().slice(-6)}`,
        mesReferencia: novaCobrancaMes,
        dataVencimento: novaCobrancaVenc,
        valor: valorCompra,
        status: 'Pendente',
        observacao: `Compra de ${quantidade} ${quantidade === 1 ? 'token' : 'tokens'} WhatsApp (${mensagensAdicionadas} mensagens)`
      });
    }

    await persistirRegistro({
      ...cliente,
      wppAtivo: true,
      wppMensalidade: cliente.wppMensalidade ?? VALOR_MENSAL_WPP,
      tokensComprados: (Number(cliente.tokensComprados) || 0) + quantidade,
      historicoTokens: [compraItem, ...(cliente.historicoTokens || [])],
      historicoCobrancas: cobrancas
    });
  };

  const handleAdicionarCobranca = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clienteAtivo) return;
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

    await persistirRegistro({
      ...clienteAtivo,
      historicoCobrancas: [nova, ...(clienteAtivo.historicoCobrancas || [])]
    });
    setNovaCobrancaObs('');
  };

  const handleAlterarStatusCobranca = async (
    cliente: ControleClienteSaude,
    cobrancaId: string,
    novoStatus: 'Pago' | 'Pendente' | 'Atrasado'
  ) => {
    await persistirRegistro({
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
    });
  };

  const handleRemoverCobranca = async (cliente: ControleClienteSaude, cobrancaId: string) => {
    await persistirRegistro({
      ...cliente,
      historicoCobrancas: (cliente.historicoCobrancas || []).filter((c) => c.id !== cobrancaId)
    });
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
      wppAtivo: false,
      wppMensalidade: VALOR_MENSAL_WPP,
      wppBloqueado: false,
      travarAoZerarTokens: true,
      tokensComprados: 0,
      mensagensApiDisparadas: 0,
      acessosApiWpp: 0,
      acessosWppManual: 0,
      mensagensEnviadasManual: 0,
      historicoCobrancas: [],
      historicoTokens: []
    });
  };

  // =========================================================================
  // VISÃO DEDICADA DO CLIENTE (ABA DO CLIENTE: TRAVA, PLANO, WPP R$49,90 E TOKENS)
  // =========================================================================
  if (clienteAtivo) {
    const m = getMetricasCliente(clienteAtivo);
    const qtdCustomNum = Math.max(1, parseInt(qtdTokensCustom, 10) || 1);

    return (
      <div className="space-y-5">
        {/* Barra Superior da Aba do Cliente */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setClienteAbaAtivaId(null)}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-[#1c3220]">{clienteAtivo.nomeCliente}</h2>
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                    m.estaTravado
                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                      : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                  }`}
                >
                  {m.estaTravado ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  <span>{m.estaTravado ? 'API TRAVADA' : 'API LIBERADA'}</span>
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Controle individual de Plano, Trava da API WhatsApp, Pacotes de Tokens e Cobranças
              </p>
            </div>
          </div>

          {/* BOTÃO DE TRAVA MANUAL DA API */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                persistirRegistro({
                  ...clienteAtivo,
                  wppBloqueado: !clienteAtivo.wppBloqueado
                })
              }
              className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 cursor-pointer transition shadow-xs ${
                clienteAtivo.wppBloqueado
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-rose-600 hover:bg-rose-700 text-white'
              }`}
            >
              {clienteAtivo.wppBloqueado ? (
                <>
                  <Unlock className="w-4 h-4" />
                  <span>Destravar API WhatsApp</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Travar API WhatsApp</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* ALERTA DE TRAVA ATIVA */}
        {m.estaTravado && (
          <div className="bg-rose-50 border border-rose-300 text-rose-900 p-4 rounded-2xl flex items-start gap-3 text-xs">
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Disparos automáticos da API WhatsApp bloqueados para este síndico.</p>
              <p className="text-[11px] text-rose-800 mt-0.5">
                {clienteAtivo.wppBloqueado
                  ? 'A trava manual está ativada. Clique em "Destravar API WhatsApp" para liberar novamente.'
                  : 'O saldo de tokens de mensagens chegou a 0 (trava automática ativa). Compre novos tokens abaixo para liberar automaticamente.'}
              </p>
            </div>
          </div>
        )}

        {/* GRID PRINCIPAL: PLANO + BARRA WPP (R$ 49,90) | TOKENS (1 = 100 MSGS • R$ 7,50) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* COLUNA ESQUERDA (5 cols): COMPRA DO PLANO + BARRA WPP R$ 49,90 + TRAVA */}
          <div className="lg:col-span-5 space-y-4">
            {/* Card 1: Plano Cobrado */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3.5 text-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="font-bold text-sm text-[#1c3220] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#2d5a32]" />
                  <span>Plano do Cliente</span>
                </h3>
                <span className="font-mono font-black text-emerald-800 text-sm">
                  {formatarMoeda(clienteAtivo.valorMensalidade || 0)}/mês
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Plano Contratado</label>
                  <select
                    value={clienteAtivo.planoCobrado}
                    onChange={(e) => {
                      const novoPlano = e.target.value;
                      const condoVinc = condominios.find((c) => c.id === clienteAtivo.condominioId);
                      const novoValor =
                        PLANOS_OPCOES.includes(novoPlano as Plano) && condoVinc
                          ? calcularMensalidade(
                              Math.max(1, Number(condoVinc.unidades) || 1),
                              condoVinc.complexidade || 'Tranquilo',
                              novoPlano as Plano,
                              Number(condoVinc.fatorAjuste) || 1.0
                            ).valorFinal
                          : clienteAtivo.valorMensalidade;
                      persistirRegistro({
                        ...clienteAtivo,
                        planoCobrado: novoPlano,
                        valorMensalidade: novoValor
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold text-[#1c3220] bg-white"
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
                  <label className="block font-bold text-slate-700 mb-1">Mensalidade Plano (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={clienteAtivo.valorMensalidade === 0 ? '' : clienteAtivo.valorMensalidade}
                    onChange={(e) =>
                      persistirRegistro({
                        ...clienteAtivo,
                        valorMensalidade: parseFloat(e.target.value) || 0
                      })
                    }
                    placeholder="0,00"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono font-bold text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Card 2: Barra de WhatsApp (R$ 49,90/mês) + Trava Automática */}
            <div className="bg-[#142618] text-white p-4 sm:p-5 rounded-2xl border border-[#2d5a32] shadow-sm space-y-4 text-xs">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Adicional WhatsApp API</span>
                  </span>
                  <h3 className="text-base font-black text-white mt-0.5">
                    Módulo WhatsApp Síndico — R$ 49,90/mês
                  </h3>
                  <p className="text-[11px] text-emerald-200/80 mt-0.5">
                    Ative o WhatsApp oficial para o síndico e some R$ 49,90 à mensalidade do cliente.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleWppAtivo(clienteAtivo)}
                  className={`px-3.5 py-2 rounded-xl font-black text-xs shrink-0 cursor-pointer transition ${
                    clienteAtivo.wppAtivo
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'bg-white/15 text-white hover:bg-white/25 border border-white/20'
                  }`}
                >
                  {clienteAtivo.wppAtivo ? '✓ Ativo (R$ 49,90)' : '+ Incluir Wpp'}
                </button>
              </div>

              {/* Trava Automática ao Zerar Tokens */}
              <label className="flex items-center justify-between gap-3 bg-[#1c3220] border border-[#2d5a32] p-3 rounded-xl cursor-pointer">
                <div>
                  <span className="font-bold text-white block">Trava Automática ao Zerar Tokens</span>
                  <span className="text-[10px] text-emerald-200/80">
                    Bloqueia novos disparos na API quando o saldo de mensagens chegar a zero
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(clienteAtivo.travarAoZerarTokens)}
                  onChange={(e) =>
                    persistirRegistro({
                      ...clienteAtivo,
                      travarAoZerarTokens: e.target.checked
                    })
                  }
                  className="w-4 h-4 accent-emerald-400 cursor-pointer shrink-0"
                />
              </label>

              {/* Resumo Financeiro Mensal do Cliente */}
              <div className="pt-3 border-t border-emerald-800/70 space-y-1.5">
                <div className="flex justify-between text-emerald-200/90">
                  <span>Mensalidade do Plano:</span>
                  <span className="font-mono font-bold">{formatarMoeda(clienteAtivo.valorMensalidade || 0)}</span>
                </div>
                <div className="flex justify-between text-emerald-200/90">
                  <span>Adicional WhatsApp API:</span>
                  <span className="font-mono font-bold">{formatarMoeda(m.valorWppMensal)}</span>
                </div>
                <div className="flex justify-between text-white text-sm font-black pt-1.5 border-t border-emerald-800/50">
                  <span>Total Mensal Cobrado:</span>
                  <span className="font-mono text-amber-300">{formatarMoeda(m.totalMensalCliente)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* COLUNA DIREITA (7 cols): CONSUMO REAL API, CUSTO META E COMPRA DE TOKENS */}
          <div className="lg:col-span-7 space-y-4">
            {/* Card 3: Medidor de Disparos da API, Saldo de Tokens e Custo Meta */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-bold text-sm text-[#1c3220] flex items-center gap-2">
                    <Coins className="w-4 h-4 text-amber-600" />
                    <span>Tokens & Disparos da API WhatsApp</span>
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Regra comercial: <strong>1 Token = 100 mensagens</strong> por <strong>R$ 7,50 cada</strong>
                  </p>
                </div>
                <span className="bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1 rounded-full text-[11px] font-black font-mono">
                  {m.tokensComprados} {m.tokensComprados === 1 ? 'Token' : 'Tokens'} ({m.franquiaMensagens} msgs)
                </span>
              </div>

              {/* 4 Mini-KPIs de Consumo & Custo */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-[#f4f7f2] p-3 rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Msgs Disparadas</span>
                  <span className="text-lg font-black font-mono text-[#1c3220]">{m.totalMensagens}</span>
                  <span className="block text-[10px] text-slate-400">{m.totalAcessos} acessos Wpp</span>
                </div>
                <div className="bg-[#f4f7f2] p-3 rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Saldo Restante</span>
                  <span
                    className={`text-lg font-black font-mono ${
                      m.saldoMensagens === 0 ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  >
                    {m.saldoMensagens}
                  </span>
                  <span className="block text-[10px] text-slate-400">de {m.franquiaMensagens} msgs</span>
                </div>
                <div className="bg-rose-50/70 p-3 rounded-xl border border-rose-200">
                  <span className="text-[10px] font-bold uppercase text-rose-700 block">Custo API Meta</span>
                  <span className="text-lg font-black font-mono text-rose-800">{formatarMoeda(m.custoApiMeta)}</span>
                  <span className="block text-[10px] text-rose-600">~R$ 0,035/msg</span>
                </div>
                <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200">
                  <span className="text-[10px] font-bold uppercase text-emerald-700 block">Margem Wpp</span>
                  <span className="text-lg font-black font-mono text-emerald-800">{formatarMoeda(m.margemWpp)}</span>
                  <span className="block text-[10px] text-emerald-700">Wpp + Tokens - Meta</span>
                </div>
              </div>

              {/* Barra de Progresso do Saldo de Mensagens */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-slate-600">Consumo da Franquia de Tokens</span>
                  <span className="font-mono text-slate-800">
                    {m.totalMensagens} / {m.franquiaMensagens} msgs ({m.percentualUso}%)
                  </span>
                </div>
                <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all rounded-full ${
                      m.estaTravado || m.percentualUso >= 95
                        ? 'bg-rose-600'
                        : m.percentualUso >= 75
                        ? 'bg-amber-500'
                        : 'bg-[#2d5a32]'
                    }`}
                    style={{ width: `${m.franquiaMensagens > 0 ? m.percentualUso : 0}%` }}
                  />
                </div>
              </div>

              {/* Compra de Tokens */}
              <div className="bg-[#f8faf6] p-3.5 rounded-xl border border-emerald-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#1c3220] flex items-center gap-1.5">
                    <ShoppingCart className="w-4 h-4 text-[#2d5a32]" />
                    <span>Comprar / Adicionar Tokens (1 token = 100 msgs • R$ 7,50)</span>
                  </span>
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={lancarCobrancaAoComprar}
                      onChange={(e) => setLancarCobrancaAoComprar(e.target.checked)}
                      className="accent-[#2d5a32] cursor-pointer"
                    />
                    <span>Lançar no histórico de cobranças</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[1, 5, 10].map((qtd) => (
                    <button
                      key={qtd}
                      type="button"
                      onClick={() => handleComprarTokens(clienteAtivo, qtd)}
                      className="p-2.5 rounded-xl bg-white hover:bg-[#e8f0e6] border border-slate-300 hover:border-[#2d5a32] text-left transition cursor-pointer shadow-2xs"
                    >
                      <span className="font-black text-[#1c3220] block">
                        +{qtd} {qtd === 1 ? 'Token' : 'Tokens'} ({qtd * MSGS_POR_TOKEN} msgs)
                      </span>
                      <span className="text-[11px] font-mono font-bold text-[#2d5a32]">
                        {formatarMoeda(qtd * VALOR_POR_TOKEN)}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                  <div className="flex items-center gap-2 flex-1">
                    <input
                      type="number"
                      min="1"
                      value={qtdTokensCustom}
                      onChange={(e) => setQtdTokensCustom(e.target.value)}
                      className="w-24 px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono font-bold text-center"
                    />
                    <span className="text-[11px] text-slate-600 font-semibold">
                      tokens = <strong>{qtdCustomNum * MSGS_POR_TOKEN} msgs</strong> ({formatarMoeda(qtdCustomNum * VALOR_POR_TOKEN)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleComprarTokens(clienteAtivo, qtdCustomNum)}
                    className="px-4 py-2 bg-[#2d5a32] hover:bg-[#1f4223] text-white font-bold rounded-xl cursor-pointer transition shrink-0"
                  >
                    + Comprar Tokens
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* HISTÓRICO DE COBRANÇAS DO CLIENTE */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4 text-xs">
          <h3 className="font-bold text-sm text-[#1c3220] flex items-center gap-2 border-b border-slate-100 pb-3">
            <Receipt className="w-4 h-4 text-[#2d5a32]" />
            <span>Histórico de Cobranças — {clienteAtivo.nomeCliente}</span>
          </h3>

          <form onSubmit={handleAdicionarCobranca} className="bg-[#f4f7f2] p-3.5 rounded-xl border border-slate-200 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">Mês / Ref *</label>
                <input
                  type="text"
                  required
                  value={novaCobrancaMes}
                  onChange={(e) => setNovaCobrancaMes(e.target.value)}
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
                placeholder="Observação opcional (ex: Mensalidade + Wpp + Tokens)..."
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

          <div className="space-y-2">
            {(clienteAtivo.historicoCobrancas || []).length === 0 ? (
              <div className="p-6 text-center text-slate-400 border border-dashed border-slate-300 rounded-xl">
                Nenhuma cobrança registrada ainda para este cliente.
              </div>
            ) : (
              (clienteAtivo.historicoCobrancas || []).map((cob) => (
                <div
                  key={cob.id}
                  className="p-3 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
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
                        onClick={() => handleAlterarStatusCobranca(clienteAtivo, cob.id, 'Pago')}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-[10px] cursor-pointer"
                      >
                        Marcar Pago
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleAlterarStatusCobranca(clienteAtivo, cob.id, 'Pendente')}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold rounded-lg text-[10px] cursor-pointer"
                      >
                        Reabrir
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoverCobranca(clienteAtivo, cob.id)}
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
    );
  }

  // =========================================================================
  // VISÃO GERAL: LISTA DE CLIENTES COM TRAVA, PLANO, WPP R$ 49,90, TOKENS E CUSTO
  // =========================================================================
  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#1c3220] flex items-center gap-2">
            <Users className="w-5 h-5 text-[#2d5a32]" />
            <span>Controle — Planos, WhatsApp API (R$ 49,90), Tokens & Cobranças</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Clique em um cliente para abrir sua aba dedicada com <strong>Trava da API</strong>, <strong>Plano</strong>, <strong>Adicional Wpp (R$ 49,90/mês)</strong> e <strong>Tokens (100 msgs • R$ 7,50)</strong>.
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
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Clientes / Trava</span>
            <Building2 className="w-4 h-4 text-[#2d5a32]" />
          </div>
          <p className="text-2xl font-black text-[#1c3220] font-mono">{kpis.totalClientes}</p>
          <p className="text-[11px] text-slate-500">
            {kpis.clientesWppAtivo} com Wpp ativo •{' '}
            <strong className={kpis.clientesTravados > 0 ? 'text-rose-600' : 'text-emerald-700'}>
              {kpis.clientesTravados} travado(s)
            </strong>
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-emerald-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">Receita Mensal (MRR)</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-emerald-800 font-mono">{formatarMoeda(kpis.mrrTotal)}</p>
          <p className="text-[11px] text-slate-500">
            Planos + Wpp • Tokens: <strong>{formatarMoeda(kpis.receitaTokensTotal)}</strong>
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Disparos API Wpp</span>
            <MessageSquare className="w-4 h-4 text-[#2d5a32]" />
          </div>
          <p className="text-2xl font-black text-[#1c3220] font-mono">{kpis.totalMensagensWpp}</p>
          <p className="text-[11px] text-slate-500">{kpis.totalAcessosWpp} acessos registrados no Bot</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-rose-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-rose-700 uppercase tracking-wider">Custo Real API Meta</span>
            <Coins className="w-4 h-4 text-rose-600" />
          </div>
          <p className="text-2xl font-black text-rose-800 font-mono">{formatarMoeda(kpis.custoTotalMeta)}</p>
          <p className="text-[11px] text-slate-500">Base: ~R$ 0,035 por mensagem</p>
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

      {/* Tabela de Clientes */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabela de controle de clientes">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-[#1c3220] text-white font-bold text-[11px] uppercase tracking-wider">
              <tr>
                <th className="p-3.5">Cliente / Condomínio</th>
                <th className="p-3.5">Plano & Wpp</th>
                <th className="p-3.5 text-center">Trava API</th>
                <th className="p-3.5 text-center">Disparos / Saldo</th>
                <th className="p-3.5 text-right">Custo Meta</th>
                <th className="p-3.5 text-right">Total Mensal</th>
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

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3.5">
                        <button
                          type="button"
                          onClick={() => abrirAbaCliente(item)}
                          className="text-left group cursor-pointer"
                        >
                          <p className="font-bold text-[#1c3220] group-hover:text-[#2d5a32] group-hover:underline">
                            {item.nomeCliente}
                          </p>
                          {item.cnpj && <p className="text-[10px] font-mono text-slate-400">{item.cnpj}</p>}
                        </button>
                      </td>

                      <td className="p-3.5 whitespace-nowrap">
                        <div className="flex flex-col gap-1 items-start">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#e8f0e6] text-[#2d5a32] border border-emerald-200">
                            {item.planoCobrado}
                          </span>
                          <span
                            className={`text-[10px] font-bold ${
                              item.wppAtivo ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          >
                            {item.wppAtivo ? '✓ Wpp R$ 49,90/mês' : 'Wpp não contratado'}
                          </span>
                        </div>
                      </td>

                      <td className="p-3.5 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            persistirRegistro({ ...item, wppBloqueado: !item.wppBloqueado })
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border cursor-pointer transition ${
                            m.estaTravado
                              ? 'bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-200'
                              : 'bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-200'
                          }`}
                          title="Clique para travar ou destravar a API deste síndico"
                        >
                          {m.estaTravado ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                          <span>{m.estaTravado ? 'Travado' : 'Liberado'}</span>
                        </button>
                      </td>

                      <td className="p-3.5 text-center whitespace-nowrap">
                        <span className="font-mono font-bold text-slate-900">
                          {m.totalMensagens} / {m.franquiaMensagens} msgs
                        </span>
                        <span className="block text-[10px] text-slate-500">
                          {m.tokensComprados} token(s) • Saldo: <strong>{m.saldoMensagens}</strong>
                        </span>
                      </td>

                      <td className="p-3.5 text-right font-mono font-bold text-rose-700 whitespace-nowrap">
                        {formatarMoeda(m.custoApiMeta)}
                      </td>

                      <td className="p-3.5 text-right font-mono font-black text-emerald-800 whitespace-nowrap">
                        {formatarMoeda(m.totalMensalCliente)}
                      </td>

                      <td className="p-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => abrirAbaCliente(item)}
                            className="px-3 py-1.5 rounded-xl bg-[#1c3220] hover:bg-[#2d5a32] text-white font-bold text-[11px] cursor-pointer transition"
                          >
                            Abrir Cliente
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIsNovoCliente(false);
                              setModalCliente({ ...item });
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#2d5a32] hover:bg-emerald-50 cursor-pointer"
                            title="Editar dados"
                            aria-label="Editar cliente"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExcluirRegistro(item)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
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

      {/* MODAL: ADICIONAR / EDITAR DADOS DO CLIENTE */}
      {modalCliente && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleSalvarModalCliente}
            className="bg-white rounded-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-base text-[#1c3220] flex items-center gap-2">
                <Users className="w-5 h-5 text-[#2d5a32]" />
                <span>{isNovoCliente ? 'Adicionar Cliente ao Controle' : 'Editar Cliente'}</span>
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
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-semibold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Plano Cobrado *</label>
                  <select
                    value={modalCliente.planoCobrado}
                    onChange={(e) => setModalCliente({ ...modalCliente, planoCobrado: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold text-[#1c3220] bg-white"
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
                  <label className="block font-bold text-slate-700 mb-1">Mensalidade Plano (R$) *</label>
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
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono font-bold text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#f4f7f2] p-3.5 rounded-xl border border-slate-200">
                <label className="flex items-center gap-2 font-bold text-[#1c3220] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(modalCliente.wppAtivo)}
                    onChange={(e) => setModalCliente({ ...modalCliente, wppAtivo: e.target.checked })}
                    className="accent-[#2d5a32] cursor-pointer"
                  />
                  <span>Incluir WhatsApp (R$ 49,90/mês)</span>
                </label>

                <label className="flex items-center gap-2 font-bold text-rose-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(modalCliente.wppBloqueado)}
                    onChange={(e) => setModalCliente({ ...modalCliente, wppBloqueado: e.target.checked })}
                    className="accent-rose-600 cursor-pointer"
                  />
                  <span>API Travada (Bloqueada)</span>
                </label>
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
                <span>Salvar Cliente</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
