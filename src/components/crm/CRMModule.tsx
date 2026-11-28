import React, { useState, useEffect } from 'react';
import { Condominio, Complexidade, Plano, ServicoExtra, ServicoPrestado, B2BLead } from '../../types';
import { SERVICOS_PRESTADOS_INICIAIS } from '../../data/initialData';
import { subscribeToCollection, saveCollectionToFirestore } from '../../lib/firebase';
import { calcularMensalidade, formatarMoeda } from '../../utils/pricingEngine';
import { ProposalModal } from './ProposalModal';
import { B2BFunnelSection } from './B2BFunnelSection';
import { ContratosAlertas } from '../erp/ContratosAlertas';
import { Calculator, Plus, ArrowRight, FileCheck, Layers, Sparkles, DollarSign, ArrowUpRight, CheckCircle2, ChevronRight, HelpCircle, XCircle, RotateCcw, X, Search, Trash2, Clock, FileText, Building2, Filter, Edit3, UserCheck } from 'lucide-react';

interface CRMModuleProps {
  condominios: Condominio[];
  setCondominios: React.Dispatch<React.SetStateAction<Condominio[]>>;
  servicosExtras: ServicoExtra[];
  setServicosExtras: React.Dispatch<React.SetStateAction<ServicoExtra[]>>;
  subTab: string;
  setSubTab?: (subTab: string) => void;
}

export const CRMModule: React.FC<CRMModuleProps> = ({
  condominios,
  setCondominios,
  servicosExtras,
  setServicosExtras,
  subTab,
  setSubTab
}) => {
  // Simulator State
  const [customId, setCustomId] = useState('');
  const [nome, setNome] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [unidades, setUnidades] = useState<number | string>(24);
  const [complexidade, setComplexidade] = useState<Complexidade>('Tranquilo');
  const [plano, setPlano] = useState<Plano>('Vos 360');
  const [fatorAjuste, setFatorAjuste] = useState<number | string>('');
  const [incluirWpp, setIncluirWpp] = useState<boolean>(false);
  const [qtdTokensWpp, setQtdTokensWpp] = useState<number | string>('');
  const [sindico, setSindico] = useState('');
  const [sindicoWhatsapp, setSindicoWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [endereco, setEndereco] = useState('');
  const [kanbanDestino, setKanbanDestino] = useState<'administracao' | 'sindico'>('administracao');

  // B2B / Síndico Leads State shared between 1.1 Simulator and Funil B2B
  const [b2bLeads, setB2bLeads] = useState<B2BLead[]>(() => {
    try {
      const saved = localStorage.getItem('vos_b2b_leads');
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
    const unsub = subscribeToCollection<B2BLead>('b2bLeads', (data) => setB2bLeads(data), []);
    return () => unsub();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('vos_b2b_leads', JSON.stringify(b2bLeads));
      saveCollectionToFirestore('b2bLeads', b2bLeads);
    } catch {}
  }, [b2bLeads]);

  // Selected proposal modal & ID editing state
  const [selectedCondoForDoc, setSelectedCondoForDoc] = useState<Condominio | null>(null);
  const [editingIdCondo, setEditingIdCondo] = useState<{ id: string; newId: string } | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Servicos Prestados State (persistido no localStorage e sincronizado no Firestore)
  const [servicosPrestados, setServicosPrestados] = useState<ServicoPrestado[]>(() => {
    try {
      const saved = localStorage.getItem('vos_servicos_prestados');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      return SERVICOS_PRESTADOS_INICIAIS;
    } catch {
      return SERVICOS_PRESTADOS_INICIAIS;
    }
  });
  const [buscaServico, setBuscaServico] = useState('');
  const [modalNovoServico, setModalNovoServico] = useState(false);

  useEffect(() => {
    const unsub = subscribeToCollection<ServicoPrestado>(
      'servicosPrestados',
      (data) => setServicosPrestados(data),
      SERVICOS_PRESTADOS_INICIAIS
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('vos_servicos_prestados', JSON.stringify(servicosPrestados));
      saveCollectionToFirestore('servicosPrestados', servicosPrestados);
    } catch {}
  }, [servicosPrestados]);

  // New Servico Prestado Form State
  const [novaData, setNovaData] = useState(new Date().toISOString().split('T')[0]);
  const [novoCnpj, setNovoCnpj] = useState('');
  const [novoNomeCliente, setNovoNomeCliente] = useState('');
  const [novoServico, setNovoServico] = useState('');
  const [novasHoras, setNovasHoras] = useState<number | ''>('');
  const [novoValor, setNovoValor] = useState<number | ''>('');
  const [novaObservacao, setNovaObservacao] = useState('');

  const handleSelectCondoParaServico = (condoId: string) => {
    const selected = condominios.find(c => c.id === condoId);
    if (selected) {
      setNovoNomeCliente(selected.nome);
      setNovoCnpj(selected.cnpj);
    }
  };

  const handleSalvarServicoPrestado = (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoNomeCliente.trim() || !novoServico.trim()) return;

    const novoItem: ServicoPrestado = {
      id: `SP-${String(servicosPrestados.length + 1).padStart(3, '0')}`,
      data: novaData || new Date().toISOString().split('T')[0],
      cnpjCliente: novoCnpj || '00.000.000/0001-00',
      nomeCliente: novoNomeCliente,
      servico: novoServico,
      horasTrabalhadas: Number(novasHoras) || 0,
      valor: Number(novoValor) || 0,
      observacao: novaObservacao || 'Sem observações adicionais.'
    };

    setServicosPrestados([novoItem, ...servicosPrestados]);
    setModalNovoServico(false);
    setNovaData(new Date().toISOString().split('T')[0]);
    setNovoCnpj('');
    setNovoNomeCliente('');
    setNovoServico('');
    setNovasHoras('');
    setNovoValor('');
    setNovaObservacao('');
  };

  const handleExcluirServicoPrestado = (id: string) => {
    setServicosPrestados(servicosPrestados.filter(s => s.id !== id));
  };

  const servicosFiltrados = servicosPrestados.filter(s =>
    s.nomeCliente.toLowerCase().includes(buscaServico.toLowerCase()) ||
    s.cnpjCliente.toLowerCase().includes(buscaServico.toLowerCase()) ||
    s.servico.toLowerCase().includes(buscaServico.toLowerCase()) ||
    s.observacao.toLowerCase().includes(buscaServico.toLowerCase())
  );

  const totalHorasGerais = servicosPrestados.reduce((acc, s) => acc + s.horasTrabalhadas, 0);
  const totalValorGeral = servicosPrestados.reduce((acc, s) => acc + s.valor, 0);

  // Safe numeric conversion for calculation motor
  const parseNum = (val: number | string, defaultVal: number): number => {
    if (typeof val === 'number') return isNaN(val) ? defaultVal : val;
    if (!val || typeof val !== 'string') return defaultVal;
    const normalized = val.trim().replace(',', '.');
    const parsed = parseFloat(normalized);
    return isNaN(parsed) ? defaultVal : parsed;
  };

  const numUnidades = Math.max(1, Math.round(parseNum(unidades, 24)));
  const numFator = Math.max(0.1, parseNum(fatorAjuste, 1.0));
  const numTokensWpp = Math.max(0, Math.floor(parseNum(qtdTokensWpp, 0)));
  const valorAdicionalWpp = incluirWpp ? 49.9 : 0;
  const valorTokensWpp = numTokensWpp * 7.5;
  const totalAdicionaisWpp = valorAdicionalWpp + valorTokensWpp;

  // Live calculation output
  const calcResult = calcularMensalidade(numUnidades, complexidade, plano, numFator);
  const valorFinalComWpp = calcResult.valorFinal + totalAdicionaisWpp;

  // Compare all plans live
  const comparativoPlanos = [
    { nome: 'Vos Essencial', calc: calcularMensalidade(numUnidades, complexidade, 'Vos Essencial', numFator) },
    { nome: 'Vos Pulse', calc: calcularMensalidade(numUnidades, complexidade, 'Vos Pulse', numFator) },
    { nome: 'Vos 360', calc: calcularMensalidade(numUnidades, complexidade, 'Vos 360', numFator) },
    { nome: 'Vos Starter', calc: calcularMensalidade(numUnidades, complexidade, 'Vos Starter', numFator) },
  ];

  const gerarProximoIdCondominio = (lista: Condominio[]) => {
    const safeList = Array.isArray(lista) ? lista : [];
    const numeros = safeList
      .map((c) => {
        const rawId = c && c.id != null ? String(c.id) : '';
        const match = rawId.match(/^COND-(\d+)$/i);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter((n) => !isNaN(n));
    const maxNum = numeros.length > 0 ? Math.max(...numeros) : 100;
    const proximo = Math.max(maxNum + 1, 101);
    return `COND-${proximo}`;
  };

  const handleSalvarKanban = (destino: 'administracao' | 'sindico', e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!nome.trim()) return;

    if (destino === 'sindico') {
      const novoLeadSindico: B2BLead = {
        id: customId.trim() || `SIND-${Date.now().toString().slice(-4)}`,
        nomeCondominio: nome.trim(),
        cnpj: cnpj || undefined,
        unidades: numUnidades,
        bairroCidade: endereco.trim() || 'Curitiba/PR',
        sindicoNome: sindico.trim() || 'Síndico',
        sindicoWhatsapp: sindicoWhatsapp.trim() || '5541999999999',
        stage: 'lead_indicacao',
        valorProposta: valorFinalComWpp,
        plano,
        complexidade,
        followUpConselhoFeito: false
      };
      setB2bLeads((prev) => [novoLeadSindico, ...prev]);
      setSyncNotice(`Lead "${nome}" cadastrado no Kanban Síndico (Funil B2B) com proposta de ${formatarMoeda(valorFinalComWpp)}/mês!`);
    } else {
      const newId = customId.trim() || gerarProximoIdCondominio(condominios);
      const newCondo: Condominio = {
        id: newId,
        status: 'Cotação',
        nome,
        cnpj: cnpj || '00.000.000/0001-00',
        unidades: numUnidades,
        endereco: endereco || 'Curitiba - PR',
        sindicoResponsavel: sindico || 'A definir',
        emailCondominio: email || 'contato@condominio.com',
        numeroCondominio: sindicoWhatsapp || '(41) 90000-0000',
        banco: 'A definir',
        agenciaEConta: 'A definir',
        complexidade,
        plano,
        fatorAjuste: numFator,
        mensalidadeCalculada: valorFinalComWpp,
        livreCaixa: 5000,
        fundoObras: 0,
        fundoPintura: 0,
        fundoReforma: 0,
        gastoMedioMensal: 5000,
        rendimentoMedioMensal: 5500,
        saudeScore: 5
      };

      setCondominios([newCondo, ...condominios]);
      setSyncNotice(`Orçamento para "${nome}" cadastrado no Kanban Administração (1.4 Funil Comercial) com ID [${newId}]!`);
    }

    // Reset form
    setCustomId('');
    setNome('');
    setCnpj('');
    setSindico('');
    setSindicoWhatsapp('');
    setEmail('');
    setEndereco('');
    if (setSubTab) {
      setSubTab('funil_b2b');
    }
  };

  const handleSaveEditedId = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingIdCondo || !editingIdCondo.newId.trim()) return;

    const targetOldId = editingIdCondo.id;
    const targetNewId = editingIdCondo.newId.trim();

    setCondominios((prev) =>
      prev.map((c) => (c.id === targetOldId ? { ...c, id: targetNewId } : c))
    );
    setSyncNotice(`ID atualizado para [${targetNewId}]. Você pode selecioná-lo no Bloco 2 (Perfil Completo)!`);
    setEditingIdCondo(null);
  };

  // Exclusion Modal States
  const [leadParaExcluir, setLeadParaExcluir] = useState<{ id: string; nome: string } | null>(null);
  const [leadParaExcluirDefinitivo, setLeadParaExcluirDefinitivo] = useState<{ id: string; nome: string } | null>(null);

  const handleMoverExcluido = (id: string, nome: string) => {
    setLeadParaExcluir({ id, nome });
  };

  const confirmarMoverExcluido = () => {
    if (leadParaExcluir) {
      handleMoverStatus(leadParaExcluir.id, 'Excluído');
      setSyncNotice(`Lead "${leadParaExcluir.nome}" foi movido para a lista de Excluídos.`);
      setLeadParaExcluir(null);
    }
  };

  const handleExcluirDefinitivoPrompt = (id: string, nome: string) => {
    setLeadParaExcluirDefinitivo({ id, nome });
  };

  const confirmarExclusaoDefinitiva = () => {
    if (leadParaExcluirDefinitivo) {
      setCondominios((prev) => prev.filter((c) => c.id !== leadParaExcluirDefinitivo.id));
      setSyncNotice(`Lead "${leadParaExcluirDefinitivo.nome}" foi excluído definitivamente.`);
      setLeadParaExcluirDefinitivo(null);
    }
  };

  // Base Service Catalog (servicosExtras) Management States
  const [modalNovoServicoBase, setModalNovoServicoBase] = useState(false);
  const [editingServicoBase, setEditingServicoBase] = useState<ServicoExtra | null>(null);
  const [servicoBaseParaExcluir, setServicoBaseParaExcluir] = useState<ServicoExtra | null>(null);

  // Form fields for new or editing Base Service
  const [servicoBaseNome, setServicoBaseNome] = useState('');
  const [servicoBaseCategoria, setServicoBaseCategoria] = useState<ServicoExtra['categoria']>('Administrativa');
  const [servicoBaseValor, setServicoBaseValor] = useState<number>(150);
  const [servicoBaseUnidade, setServicoBaseUnidade] = useState<ServicoExtra['unidade']>('hora');
  const [servicoBaseDescricao, setServicoBaseDescricao] = useState('');

  const handleOpenAddServicoBase = () => {
    setServicoBaseNome('');
    setServicoBaseCategoria('Administrativa');
    setServicoBaseValor(150);
    setServicoBaseUnidade('hora');
    setServicoBaseDescricao('');
    setModalNovoServicoBase(true);
  };

  const handleOpenEditServicoBase = (se: ServicoExtra) => {
    setEditingServicoBase(se);
    setServicoBaseNome(se.nome);
    setServicoBaseCategoria(se.categoria);
    setServicoBaseValor(se.valorUnitario);
    setServicoBaseUnidade(se.unidade);
    setServicoBaseDescricao(se.descricao);
  };

  const handleSaveNovoServicoBase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!servicoBaseNome.trim()) return;

    const nextNumber = servicosExtras.length + 1;
    const newId = `EXT-${String(nextNumber).padStart(3, '0')}`;

    const novoItem: ServicoExtra = {
      id: newId,
      nome: servicoBaseNome.trim(),
      categoria: servicoBaseCategoria,
      valorUnitario: Number(servicoBaseValor),
      unidade: servicoBaseUnidade,
      descricao: servicoBaseDescricao.trim() || 'Serviço prestado sob demanda.'
    };

    setServicosExtras((prev) => [...prev, novoItem]);
    setSyncNotice(`Serviço "${novoItem.nome}" cadastrado no Catálogo Base! Atualizado no Gerador de Carta Proposta.`);
    setModalNovoServicoBase(false);
  };

  const handleSaveEditServicoBase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingServicoBase || !servicoBaseNome.trim()) return;

    setServicosExtras((prev) =>
      prev.map((s) =>
        s.id === editingServicoBase.id
          ? {
              ...s,
              nome: servicoBaseNome.trim(),
              categoria: servicoBaseCategoria,
              valorUnitario: Number(servicoBaseValor),
              unidade: servicoBaseUnidade,
              descricao: servicoBaseDescricao.trim()
            }
          : s
      )
    );

    setSyncNotice(`Valor e dados do serviço "${servicoBaseNome}" atualizados! Atualizado no Gerador de Carta Proposta.`);
    setEditingServicoBase(null);
  };

  const handleConfirmDeleteServicoBase = () => {
    if (servicoBaseParaExcluir) {
      setServicosExtras((prev) => prev.filter((s) => s.id !== servicoBaseParaExcluir.id));
      setSyncNotice(`Serviço "${servicoBaseParaExcluir.nome}" foi removido do Catálogo Base.`);
      setServicoBaseParaExcluir(null);
    }
  };

  const handleMoverStatus = (id: string, novoStatus: Condominio['status']) => {
    setCondominios((prev) =>
      prev.map((c) => (c.id === id ? { ...c, status: novoStatus } : c))
    );
  };

  const orcamentos = condominios.filter((c) => c.status === 'Cotação' || c.status === 'Interessado');
  const emTransicao = condominios.filter((c) => c.status === 'Em transição');
  const finalizados = condominios.filter((c) => c.status === 'Cliente Fidelizado');
  const perdidos = condominios.filter((c) => c.status === 'Perdido');
  const excluidos = condominios.filter((c) => c.status === 'Excluído');

  return (
    <div className="space-[#1c3220] p-4 sm:p-6 lg:p-8 space-y-8 max-w-7xl mx-auto">
      {/* SubTab: Funil B2B (Kanban Síndico + 1.4 Kanban Administração na mesma página) */}
      {subTab === 'funil_b2b' && (
        <B2BFunnelSection
          condominios={condominios}
          setCondominios={setCondominios}
          leads={b2bLeads}
          setLeads={setB2bLeads}
          showAdminKanban={true}
        />
      )}

      {/* SubTab 1: Orçamentos & Calculadora & Kanban */}
      {subTab === 'orcamentos' && (
        <div className="space-y-10">
          {/* MÓDULO 1 (FLYER BRANCO + VERDE): Gestão e Alertas de Contratos & Agenda */}
          <section className="space-y-3">
            <div className="flex items-center gap-3 px-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2d5a32]" />
              <span className="text-[11px] font-black uppercase tracking-widest text-[#1c3220]">
                Módulo 01 • Central de Notificações, Agenda & Anotações
              </span>
              <div className="h-px flex-1 bg-[#c9dac6]" />
            </div>
            <ContratosAlertas condominios={condominios} />
          </section>

          {/* MÓDULO 2 (FLYER OFF-WHITE + BRANCO + VERDE): Simulador & Motor de Cálculo */}
          <section className="vos-flyer-offwhite p-5 sm:p-7 space-y-5">
            <div className="flex items-center gap-3">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2d5a32]" />
              <span className="text-[11px] font-black uppercase tracking-widest text-[#1c3220]">
                Módulo 02 • Pré-Cadastro & Simulador de Precificação
              </span>
              <div className="h-px flex-1 bg-[#c9dac6]" />
            </div>

          {/* TOP SECTION: Calculator & Live Pricing Motor */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Form Column */}
            <div className="lg:col-span-6 bg-white p-6 rounded-2xl border border-emerald-900/10 shadow-sm space-y-5">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                <div className="bg-[#2d5a32] p-2 rounded-xl text-white">
                  <Calculator className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#1c3220]">1.1 Pré-Cadastro & Simulador</h2>
                  <p className="text-xs text-slate-500">Insira as variáveis do condomínio para precificar via Motor VOS</p>
                </div>
              </div>

              <form onSubmit={(e) => handleSalvarKanban(kanbanDestino, e)} className="space-y-4 text-xs">
                {/* Botões de Designação de Kanban com relevo indicando qual foi selecionado */}
                <div className="bg-[#f2f5f1] p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                  <label className="block font-bold text-[#1c3220] text-xs">
                    Designar e Cadastrar Lead no Kanban:
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-1 bg-slate-200/70 rounded-xl border border-slate-300/60">
                    <button
                      type="button"
                      onClick={() => setKanbanDestino('administracao')}
                      className={`w-full font-bold py-2.5 px-4 rounded-xl transition-all flex items-center justify-center gap-2 text-xs uppercase tracking-wider cursor-pointer ${
                        kanbanDestino === 'administracao'
                          ? 'bg-[#2d5a32] text-white shadow-lg ring-2 ring-[#1c3220] -translate-y-0.5 scale-[1.02] border border-emerald-400/50'
                          : 'bg-white/80 text-slate-600 hover:bg-white hover:text-[#1c3220] border border-slate-200 opacity-80'
                      }`}
                    >
                      <Building2 className="w-4 h-4" />
                      <span>Administração</span>
                      {kanbanDestino === 'administracao' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 ml-1" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setKanbanDestino('sindico')}
                      className={`w-full font-bold py-2.5 px-4 rounded-xl transition-all flex items-center justify-center gap-2 text-xs uppercase tracking-wider cursor-pointer ${
                        kanbanDestino === 'sindico'
                          ? 'bg-[#1c3220] text-amber-300 shadow-lg ring-2 ring-amber-400 -translate-y-0.5 scale-[1.02] border border-amber-400/60'
                          : 'bg-white/80 text-slate-600 hover:bg-white hover:text-[#1c3220] border border-slate-200 opacity-80'
                      }`}
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>Síndico</span>
                      {kanbanDestino === 'sindico' && <CheckCircle2 className="w-3.5 h-3.5 text-amber-300 ml-1" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 text-center">
                    Selecionado: <strong className="text-[#1c3220]">{kanbanDestino === 'administracao' ? 'Kanban Administração (1.4 Funil Comercial)' : 'Kanban Síndico (Funil B2B de Síndicos)'}</strong>
                  </p>
                </div>

                {syncNotice && (
                  <div className="bg-emerald-800 text-emerald-100 p-3 rounded-xl text-xs font-semibold flex items-center justify-between shadow-xs">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                      <span>{syncNotice}</span>
                    </div>
                    <button type="button" onClick={() => setSyncNotice(null)} className="p-1 text-emerald-300 hover:text-white cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">Nome do Condomínio *</label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: Condomínio Batel Central"
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-[#2d5a32] focus:border-transparent outline-hidden font-medium"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <div className="flex items-center justify-between mb-1">
                      <label className="block font-bold text-slate-700">ID do Condomínio</label>
                      <button
                        type="button"
                        onClick={() => setCustomId(gerarProximoIdCondominio(condominios))}
                        className="text-[10px] text-[#2d5a32] hover:underline font-bold flex items-center gap-0.5 cursor-pointer"
                        title="Gerar ID automático"
                      >
                        <Sparkles className="w-3 h-3" /> Gerar
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder={`Ex: ${gerarProximoIdCondominio(condominios)}`}
                      value={customId}
                      onChange={(e) => setCustomId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono focus:ring-2 focus:ring-[#2d5a32] outline-hidden font-bold text-slate-800"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Número de Unidades *</label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={unidades}
                      onChange={(e) => setUnidades(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-[#2d5a32] font-semibold text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Complexidade *</label>
                    <select
                      value={complexidade}
                      onChange={(e) => setComplexidade(e.target.value as Complexidade)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-[#2d5a32] font-medium"
                    >
                      <option value="Tranquilo">Tranquilo (+ R$ 50,00)</option>
                      <option value="Moderado">Moderado (+ R$ 150,00)</option>
                      <option value="Difícil">Difícil (+ R$ 250,00)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Plano Escolhido *</label>
                    <select
                      value={plano}
                      onChange={(e) => setPlano(e.target.value as Plano)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-[#2d5a32] font-semibold text-[#2d5a32]"
                    >
                      <option value="Vos Essencial">Vos Essencial (105%)</option>
                      <option value="Vos Pulse">Vos Pulse (125%)</option>
                      <option value="Vos 360">Vos 360 (135%)</option>
                      <option value="Vos Starter">Vos Starter (Fixo R$ 129,90)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Fator de Ajuste (Negociação)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.1"
                      max="5.0"
                      placeholder="1.0"
                      value={fatorAjuste}
                      onChange={(e) => setFatorAjuste(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-[#2d5a32] font-mono"
                    />
                  </div>
                </div>

                {/* Adicional WhatsApp API (R$ 49,90/mês) + Quantidade de Tokens (100 msgs • R$ 7,50 cada) */}
                <div className="bg-[#f4f7f2] border border-emerald-200 rounded-xl p-3 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-stretch">
                    {/* Coluna 1: Toggle Plano WhatsApp API */}
                    <label
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border cursor-pointer select-none transition-all ${
                        incluirWpp
                          ? 'bg-emerald-50 border-[#2d5a32] shadow-2xs'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={incluirWpp}
                          onChange={(e) => setIncluirWpp(e.target.checked)}
                          className="w-4 h-4 accent-[#2d5a32] rounded cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="block font-bold text-[#1c3220] text-xs leading-tight truncate">
                            Plano WhatsApp API
                          </span>
                          <span className="block text-[10px] text-slate-500 leading-tight mt-0.5">
                            Chatbot oficial do síndico
                          </span>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono font-black text-[11px] text-[#2d5a32] bg-[#e8f0e6] px-2 py-0.5 rounded-md">
                        +R$ 49,90
                      </span>
                    </label>

                    {/* Coluna 2: Quantidade de Tokens */}
                    <div className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-white border border-slate-200">
                      <div className="min-w-0">
                        <label
                          htmlFor="simulador-tokens-wpp"
                          className="block font-bold text-[#1c3220] text-xs leading-tight"
                        >
                          Tokens Wpp
                        </label>
                        <span className="block text-[10px] text-slate-500 leading-tight mt-0.5">
                          100 msgs • R$ 7,50/un
                        </span>
                      </div>
                      <input
                        id="simulador-tokens-wpp"
                        type="number"
                        min="0"
                        step="1"
                        placeholder="0"
                        value={qtdTokensWpp}
                        onChange={(e) => setQtdTokensWpp(e.target.value)}
                        className="w-20 px-2.5 py-1.5 bg-[#f8faf6] rounded-lg border border-slate-300 focus:ring-2 focus:ring-[#2d5a32] font-mono font-bold text-center text-slate-900 shrink-0"
                      />
                    </div>
                  </div>

                  {(incluirWpp || numTokensWpp > 0) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#e8f0e6] text-[11px] font-semibold text-[#1c3220]">
                      <span>
                        {[
                          incluirWpp ? 'Plano Wpp (R$ 49,90)' : '',
                          numTokensWpp > 0
                            ? `${numTokensWpp} ${numTokensWpp === 1 ? 'token' : 'tokens'} (${numTokensWpp * 100} msgs • ${formatarMoeda(valorTokensWpp)})`
                            : ''
                        ]
                          .filter(Boolean)
                          .join(' + ')}
                      </span>
                      <span className="font-mono font-black text-[#2d5a32]">
                        Total adicional: +{formatarMoeda(totalAdicionaisWpp)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="border-t border-slate-100 pt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">CNPJ (Opcional)</label>
                    <input
                      type="text"
                      placeholder="00.000.000/0001-00"
                      value={cnpj}
                      onChange={(e) => setCnpj(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Síndico Responsável</label>
                    <input
                      type="text"
                      placeholder="Nome do Síndico"
                      value={sindico}
                      onChange={(e) => setSindico(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">WhatsApp / Contato</label>
                    <input
                      type="text"
                      placeholder="5541999999999"
                      value={sindicoWhatsapp}
                      onChange={(e) => setSindicoWhatsapp(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full bg-[#2d5a32] hover:bg-[#1f4223] text-white font-bold py-2.5 px-4 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 text-xs uppercase tracking-wider cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {kanbanDestino === 'sindico'
                      ? 'Salvar Lead no Kanban Síndico'
                      : 'Salvar Lead no Kanban Administração'}
                  </span>
                </button>
              </form>
            </div>

            {/* Live Pricing Breakdown Motor */}
            <div className="lg:col-span-6 bg-[#1c3220] text-white p-6 rounded-2xl shadow-xl flex flex-col justify-between border border-[#2d5a32]">
              <div>
                <div className="flex items-center justify-between border-b border-emerald-800/80 pb-3 mb-4">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-emerald-300" />
                    <h3 className="text-base font-bold text-emerald-50">1.2 Motor de Cálculo da Mensalidade</h3>
                  </div>
                  <span className="bg-emerald-800 text-emerald-200 px-2.5 py-1 rounded-md text-[10px] font-mono uppercase tracking-widest font-bold">
                    Equação do Valor
                  </span>
                </div>

                {/* Main Result Display */}
                <div className="bg-[#122215] p-5 rounded-xl border border-emerald-700/50 mb-5 shadow-inner text-center">
                  <span className="text-xs text-emerald-300 uppercase tracking-widest font-semibold">Valor Final Estimado</span>
                  <div className="text-4xl font-black text-emerald-300 my-1 tracking-tight">
                    {formatarMoeda(valorFinalComWpp)} <span className="text-sm font-normal text-emerald-100">/mês</span>
                  </div>
                  <p className="text-[11px] text-emerald-200/80 italic">
                    Plano {plano} • {numUnidades} unidades • Complexidade {complexidade} • Fator {numFator}
                    {incluirWpp ? ' • + Wpp (R$ 49,90)' : ''}
                    {numTokensWpp > 0 ? ` • + ${numTokensWpp} token(s) (${numTokensWpp * 100} msgs)` : ''}
                  </p>
                </div>

                {/* Sequential Step Breakdown */}
                <div className="space-y-2.5 text-xs">
                  {/* Step A */}
                  <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#244528]/80 border border-emerald-700/40">
                    <div>
                      <span className="text-emerald-300 font-bold">Passo A (Por Unidade):</span>
                      <p className="text-[11px] text-emerald-100/80">{numUnidades} un x {formatarMoeda(calcResult.taxaPorUnidade)}/un</p>
                    </div>
                    <span className="font-mono font-bold text-white">{formatarMoeda(calcResult.passoA)}</span>
                  </div>

                  {/* Step B */}
                  <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#244528]/80 border border-emerald-700/40">
                    <div>
                      <span className="text-emerald-300 font-bold">Passo B (Complexidade):</span>
                      <p className="text-[11px] text-emerald-100/80">
                        {formatarMoeda(calcResult.passoA)} + Taxa {complexidade} ({formatarMoeda(calcResult.taxaComplexidade)})
                      </p>
                    </div>
                    <span className="font-mono font-bold text-white">{formatarMoeda(calcResult.passoB)}</span>
                  </div>

                  {/* Step C */}
                  <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#244528]/80 border border-emerald-700/40">
                    <div>
                      <span className="text-emerald-300 font-bold">Passo C (Multiplicador do Plano):</span>
                      <p className="text-[11px] text-emerald-100/80">
                        {plano === 'Vos Starter' ? 'Plano Starter (Valor Fixo R$ 129,90)' : `${formatarMoeda(calcResult.passoB)} x ${(calcResult.multiplicadorPlano * 100).toFixed(0)}% (${plano})`}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-white">{formatarMoeda(calcResult.subtotalPlano)}</span>
                  </div>

                  {/* Step D / Fator */}
                  <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#244528]/80 border border-emerald-700/40">
                    <div>
                      <span className="text-emerald-300 font-bold">Passo D (Fator de Ajuste):</span>
                      <p className="text-[11px] text-emerald-100/80">
                        Multiplicador de negociação: {calcResult.fatorAjuste} ({numFator < 1 ? `Desconto de ${((1 - numFator) * 100).toFixed(0)}%` : numFator > 1 ? `Acréscimo de ${((numFator - 1) * 100).toFixed(0)}%` : 'Sem ajuste'})
                      </p>
                    </div>
                    <span className="font-mono font-bold text-emerald-300">{formatarMoeda(calcResult.valorFinal)}</span>
                  </div>

                  {/* Step E: WhatsApp API + Tokens */}
                  {(incluirWpp || numTokensWpp > 0) && (
                    <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#244528]/80 border border-amber-500/40">
                      <div>
                        <span className="text-amber-300 font-bold">Passo E (WhatsApp API & Tokens):</span>
                        <p className="text-[11px] text-emerald-100/80">
                          {[
                            incluirWpp ? 'Módulo Wpp (R$ 49,90)' : '',
                            numTokensWpp > 0
                              ? `${numTokensWpp} ${numTokensWpp === 1 ? 'token' : 'tokens'} (${numTokensWpp * 100} msgs • ${formatarMoeda(valorTokensWpp)})`
                              : ''
                          ]
                            .filter(Boolean)
                            .join(' + ')}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-amber-300">+ {formatarMoeda(totalAdicionaisWpp)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Compare Plans Matrix */}
              <div className="mt-6 border-t border-emerald-800/80 pt-4">
                <span className="block text-[11px] font-bold text-emerald-300 mb-2 uppercase tracking-wider">
                  Simulação Comparativa dos 4 Planos (Clique para Selecionar)
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                  {comparativoPlanos.map((item) => (
                    <div
                      key={item.nome}
                      onClick={() => setPlano(item.nome as Plano)}
                      className={`p-2 rounded-lg cursor-pointer transition-all border ${
                        plano === item.nome
                          ? 'bg-emerald-600 border-white text-white font-bold ring-2 ring-emerald-300/40 shadow-md'
                          : 'bg-[#122215] border-emerald-800/60 text-emerald-200 hover:bg-[#1a331f]'
                      }`}
                    >
                      <span className="block text-[10px] uppercase font-semibold">{item.nome}</span>
                      <span className="text-xs font-black font-mono">{formatarMoeda(item.calc.valorFinal + totalAdicionaisWpp)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          </section>
        </div>
      )}

      {/* SubTab 2: 1.3 Tabela de Serviços Extras */}
      {subTab === 'extras' && (
        <div className="space-y-8">
          {/* Reference Catalog Table Section */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-[#1c3220]">Catálogo de Referência de Preços Base</h3>
                  <span className="text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full hidden md:inline-block">
                    Sincronizado c/ Carta Proposta
                  </span>
                </div>
                <p className="text-xs text-slate-500">Valores de referência da tabela homologada para consultas e Gerador de Documentos Oficiais</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="bg-[#e8f0e6] text-[#2d5a32] font-bold text-[11px] px-2.5 py-1 rounded-md border border-[#2d5a32]/20 hidden sm:inline-block">
                  Tabela Base 2026
                </span>
                <button
                  onClick={handleOpenAddServicoBase}
                  className="px-3 py-1.5 bg-[#2d5a32] hover:bg-[#1f4223] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Cadastrar Serviço Base</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {servicosExtras.map((se) => (
                <div key={se.id} className="p-4 rounded-xl border border-slate-200 bg-[#fafbfc] space-y-3 text-xs flex flex-col justify-between hover:border-emerald-300 transition-colors">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between">
                      <span className="bg-[#e8f0e6] text-[#2d5a32] text-[10px] font-bold px-2 py-0.5 rounded-full uppercase">
                        {se.categoria}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400 font-bold">{se.id}</span>
                    </div>
                    <h4 className="font-bold text-slate-900 text-sm">{se.nome}</h4>
                    <p className="text-[11px] text-slate-500 leading-tight">{se.descricao}</p>
                  </div>

                  <div className="pt-2 border-t border-slate-200 space-y-2">
                    <div className="flex items-center justify-between font-mono">
                      <span className="text-[11px] text-slate-500">Tarifa Ref.:</span>
                      <span className="font-bold text-[#2d5a32]">
                        {se.valorUnitario > 0 ? `${formatarMoeda(se.valorUnitario)} / ${se.unidade}` : 'Sob Orçamento'}
                      </span>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-100">
                      <button
                        onClick={() => handleOpenEditServicoBase(se)}
                        className="px-2.5 py-1 bg-white hover:bg-emerald-50 text-[#2d5a32] border border-slate-200 hover:border-emerald-300 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                        title="Alterar Valor / Dados do Serviço"
                      >
                        <Edit3 className="w-3 h-3 text-[#2d5a32]" />
                        <span>Editar Valor</span>
                      </button>
                      <button
                        onClick={() => setServicoBaseParaExcluir(se)}
                        className="p-1.5 bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 hover:border-rose-200 rounded-md transition-colors cursor-pointer"
                        title="Remover Serviço do Catálogo Base"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Main Card: Lista de Serviços Prestados */}
          <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-xs space-y-6">
            
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-5">
              <div>
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[#2d5a32]" />
                  <h2 className="text-xl font-bold text-[#1c3220]">1.3 Tabela de Serviços Extras Prestados</h2>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Registro e controle de lançamentos de serviços avulsos e horas técnicas faturadas
                </p>
              </div>

              <button
                onClick={() => setModalNovoServico(true)}
                className="px-4 py-2 bg-[#2d5a32] hover:bg-[#1f4223] text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Lançar Novo Serviço Prestado</span>
              </button>
            </div>

            {/* KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-[#f8faf6] p-4 rounded-xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                  Total Faturado (Extras)
                </span>
                <span className="text-2xl font-black text-[#2d5a32] font-mono">
                  {formatarMoeda(totalValorGeral)}
                </span>
              </div>
              <div className="bg-[#f8faf6] p-4 rounded-xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                  Total Horas Trabalhadas
                </span>
                <span className="text-2xl font-black text-slate-800 font-mono">
                  {totalHorasGerais} h
                </span>
              </div>
              <div className="bg-[#f8faf6] p-4 rounded-xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                  Total de Atendimentos
                </span>
                <span className="text-2xl font-black text-slate-800 font-mono">
                  {servicosPrestados.length} lançamentos
                </span>
              </div>
            </div>

            {/* Filter / Search Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-[#f8faf6] p-3 rounded-xl border border-slate-200">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar por cliente, CNPJ ou serviço..."
                  value={buscaServico}
                  onChange={(e) => setBuscaServico(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-white rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-[#2d5a32]"
                />
              </div>
              <span className="text-xs text-slate-500 font-medium">
                Exibindo {servicosFiltrados.length} de {servicosPrestados.length} registros
              </span>
            </div>

            {/* MAIN DATA TABLE: SERVIÇOS PRESTADOS */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-2xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#1c3220] text-emerald-100 font-bold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="p-3.5 whitespace-nowrap">DATA</th>
                    <th className="p-3.5 whitespace-nowrap">CNPJ CLIENTE</th>
                    <th className="p-3.5 whitespace-nowrap">NOME</th>
                    <th className="p-3.5 whitespace-nowrap">SERVIÇO</th>
                    <th className="p-3.5 whitespace-nowrap text-center">HORAS TRABALHADAS</th>
                    <th className="p-3.5 whitespace-nowrap text-right">VALOR</th>
                    <th className="p-3.5 min-w-[220px]">OBSERVAÇÃO</th>
                    <th className="p-3.5 text-center whitespace-nowrap">AÇÕES</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {servicosFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-400 italic">
                        Nenhum serviço prestado encontrado com os termos pesquisados.
                      </td>
                    </tr>
                  ) : (
                    servicosFiltrados.map((item) => (
                      <tr key={item.id} className="hover:bg-[#f8faf6] transition-colors">
                        {/* 0. Data */}
                        <td className="p-3.5 font-mono text-slate-700 font-bold whitespace-nowrap">
                          {item.data ? new Date(item.data + 'T00:00:00').toLocaleDateString('pt-BR') : '-'}
                        </td>

                        {/* 1. CNPJ Cliente */}
                        <td className="p-3.5 font-mono text-slate-600 font-medium whitespace-nowrap">
                          {item.cnpjCliente}
                        </td>

                        {/* 2. Nome */}
                        <td className="p-3.5 font-bold text-slate-900 whitespace-nowrap">
                          {item.nomeCliente}
                        </td>

                        {/* 3. Serviço */}
                        <td className="p-3.5">
                          <span className="bg-emerald-50 text-emerald-900 font-semibold px-2.5 py-1 rounded-md border border-emerald-200 text-[11px] inline-block">
                            {item.servico}
                          </span>
                        </td>

                        {/* 4. Horas Trabalhadas */}
                        <td className="p-3.5 text-center font-bold text-slate-800 font-mono whitespace-nowrap">
                          {item.horasTrabalhadas} h
                        </td>

                        {/* 5. Valor */}
                        <td className="p-3.5 text-right font-black text-emerald-800 font-mono text-sm whitespace-nowrap">
                          {formatarMoeda(item.valor)}
                        </td>

                        {/* 6. OBSERVAÇÃO */}
                        <td className="p-3.5 text-slate-600 text-[11px] leading-relaxed">
                          {item.observacao}
                        </td>

                        {/* Actions */}
                        <td className="p-3.5 text-center whitespace-nowrap">
                          <button
                            onClick={() => handleExcluirServicoPrestado(item.id)}
                            title="Excluir Lançamento"
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal Lançar Novo Serviço Prestado */}
      {modalNovoServico && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#2d5a32]" />
                <h3 className="text-base font-bold text-slate-900">Lançar Novo Serviço Prestado</h3>
              </div>
              <button
                onClick={() => setModalNovoServico(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSalvarServicoPrestado} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block font-bold text-slate-700 mb-1">Data *</label>
                  <input
                    type="date"
                    required
                    value={novaData}
                    onChange={(e) => setNovaData(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono focus:ring-2 focus:ring-[#2d5a32]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Selecionar Cliente Existente (Opcional)</label>
                  <select
                    onChange={(e) => handleSelectCondoParaServico(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-800"
                  >
                    <option value="">-- Preencher CNPJ e Nome --</option>
                    {condominios.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome} ({c.cnpj})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">CNPJ Cliente *</label>
                  <input
                    type="text"
                    required
                    placeholder="12.345.678/0001-90"
                    value={novoCnpj}
                    onChange={(e) => setNovoCnpj(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono focus:ring-2 focus:ring-[#2d5a32]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nome *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Residencial Batel Plaza"
                    value={novoNomeCliente}
                    onChange={(e) => setNovoNomeCliente(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-[#2d5a32]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Serviço *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Vistoria Técnica de Engenharia"
                  value={novoServico}
                  onChange={(e) => setNovoServico(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-[#2d5a32]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Horas Trabalhadas *</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    required
                    placeholder="Ex: 4.0"
                    value={novasHoras}
                    onChange={(e) => setNovasHoras(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono focus:ring-2 focus:ring-[#2d5a32]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Valor *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    placeholder="Ex: 680.00"
                    value={novoValor}
                    onChange={(e) => setNovoValor(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono focus:ring-2 focus:ring-[#2d5a32]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">OBSERVAÇÃO *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Descreva detalhes ou observações adicionais..."
                  value={novaObservacao}
                  onChange={(e) => setNovaObservacao(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-[#2d5a32]"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setModalNovoServico(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#2d5a32] hover:bg-[#1f4223] text-white rounded-xl font-bold transition-colors shadow-sm"
                >
                  Salvar Lançamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal for Document Generator */}
      {selectedCondoForDoc && (
        <ProposalModal
          condominio={selectedCondoForDoc}
          servicosExtras={servicosExtras}
          onClose={() => setSelectedCondoForDoc(null)}
        />
      )}

      {/* Modal to Edit Condominium ID */}
      {editingIdCondo && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2 text-[#1c3220]">
                <Edit3 className="w-5 h-5 text-[#2d5a32]" />
                <h3 className="font-bold text-sm">Personalizar ID do Condomínio</h3>
              </div>
              <button
                onClick={() => setEditingIdCondo(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedId} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  ID Atual: <span className="font-mono text-emerald-800 font-black">{editingIdCondo.id}</span>
                </label>
                <p className="text-[11px] text-slate-500 mb-2">
                  Defina o ID do condomínio que será utilizado para vincular e puxar todos os dados no Bloco 2 (Perfil Completo do Cliente).
                </p>
                <label className="block font-bold text-slate-700 mb-1">Novo ID do Condomínio *</label>
                <input
                  type="text"
                  required
                  value={editingIdCondo.newId}
                  onChange={(e) => setEditingIdCondo({ ...editingIdCondo, newId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-sm font-bold text-slate-900 focus:ring-2 focus:ring-[#2d5a32]"
                  placeholder="Ex: COND-2026-BATEL"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setEditingIdCondo(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#2d5a32] hover:bg-[#1f4223] text-white font-bold rounded-xl shadow-xs"
                >
                  Salvar Novo ID
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirm Move to Excluidos */}
      {leadParaExcluir && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-xl border border-rose-100 text-center">
            <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">Excluir Lead?</h3>
              <p className="text-xs text-slate-500 mt-1">
                Deseja mover <strong className="text-slate-800">"{leadParaExcluir.nome}"</strong> para a lista de Leads Excluídos? Você poderá restaurá-lo a qualquer momento.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={() => setLeadParaExcluir(null)}
                className="px-4 py-2 border rounded-xl font-bold text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={confirmarMoverExcluido}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer"
              >
                Sim, Excluir Lead
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Confirm Permanent Exclusion */}
      {leadParaExcluirDefinitivo && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-xl border border-rose-100 text-center">
            <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">Excluir Definitivamente?</h3>
              <p className="text-xs text-slate-500 mt-1">
                Atenção: Tem certeza que deseja apagar permanentemente o lead <strong className="text-slate-800">"{leadParaExcluirDefinitivo.nome}"</strong>? Esta ação removerá totalmente os dados do sistema e não poderá ser desfeita.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={() => setLeadParaExcluirDefinitivo(null)}
                className="px-4 py-2 border rounded-xl font-bold text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={confirmarExclusaoDefinitiva}
                className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer"
              >
                Excluir Definitivamente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Cadastrar Novo Serviço Base */}
      {modalNovoServicoBase && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200 space-y-5">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2 text-[#1c3220]">
                <Plus className="w-5 h-5 text-[#2d5a32]" />
                <h3 className="font-bold text-base">Cadastrar Serviço no Catálogo Base</h3>
              </div>
              <button
                onClick={() => setModalNovoServicoBase(false)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNovoServicoBase} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nome do Serviço / Rubrica *</label>
                <input
                  type="text"
                  required
                  value={servicoBaseNome}
                  onChange={(e) => setServicoBaseNome(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-medium text-slate-900 focus:ring-2 focus:ring-[#2d5a32]"
                  placeholder="Ex: Auditoria Contábil de Transição"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Categoria *</label>
                  <select
                    value={servicoBaseCategoria}
                    onChange={(e) => setServicoBaseCategoria(e.target.value as ServicoExtra['categoria'])}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-medium text-slate-900 focus:ring-2 focus:ring-[#2d5a32]"
                  >
                    <option value="Administrativa">Administrativa</option>
                    <option value="Engenharia">Engenharia</option>
                    <option value="Compras">Compras</option>
                    <option value="Assembleia">Assembleia</option>
                    <option value="Laudo">Laudo</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Valor Ref. (R$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={servicoBaseValor}
                    onChange={(e) => setServicoBaseValor(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-slate-900 focus:ring-2 focus:ring-[#2d5a32]"
                    placeholder="0.00"
                  />
                  <p className="text-[10px] text-slate-400 mt-0.5">Use 0 para 'Sob Orçamento'</p>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Unidade *</label>
                  <select
                    value={servicoBaseUnidade}
                    onChange={(e) => setServicoBaseUnidade(e.target.value as ServicoExtra['unidade'])}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-medium text-slate-900 focus:ring-2 focus:ring-[#2d5a32]"
                  >
                    <option value="hora">Hora</option>
                    <option value="evento">Evento</option>
                    <option value="processo">Processo</option>
                    <option value="sob_consulta">Sob Consulta</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Descrição Curta *</label>
                <textarea
                  required
                  rows={2}
                  value={servicoBaseDescricao}
                  onChange={(e) => setServicoBaseDescricao(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-medium text-slate-900 focus:ring-2 focus:ring-[#2d5a32]"
                  placeholder="Descrição do serviço exibida na Carta Proposta..."
                />
              </div>

              <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 text-[11px] text-emerald-800 space-y-1">
                <span className="font-bold flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
                  Sincronização Automática:
                </span>
                <p>
                  Ao cadastrar este serviço, ele será automaticamente incluído no catálogo e exibido no Gerador de Documentos Oficiais (Carta Proposta).
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setModalNovoServicoBase(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#2d5a32] hover:bg-[#1f4223] text-white font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  Salvar Serviço Base
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Editar Valor / Dados do Serviço Base */}
      {editingServicoBase && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200 space-y-5">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2 text-[#1c3220]">
                <Edit3 className="w-5 h-5 text-[#2d5a32]" />
                <h3 className="font-bold text-base">Alterar Valor / Dados do Serviço Base</h3>
              </div>
              <button
                onClick={() => setEditingServicoBase(null)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditServicoBase} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nome do Serviço / Rubrica *</label>
                <input
                  type="text"
                  required
                  value={servicoBaseNome}
                  onChange={(e) => setServicoBaseNome(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-medium text-slate-900 focus:ring-2 focus:ring-[#2d5a32]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Categoria *</label>
                  <select
                    value={servicoBaseCategoria}
                    onChange={(e) => setServicoBaseCategoria(e.target.value as ServicoExtra['categoria'])}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-medium text-slate-900 focus:ring-2 focus:ring-[#2d5a32]"
                  >
                    <option value="Administrativa">Administrativa</option>
                    <option value="Engenharia">Engenharia</option>
                    <option value="Compras">Compras</option>
                    <option value="Assembleia">Assembleia</option>
                    <option value="Laudo">Laudo</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Valor Ref. (R$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={servicoBaseValor}
                    onChange={(e) => setServicoBaseValor(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-slate-900 focus:ring-2 focus:ring-[#2d5a32]"
                  />
                  <p className="text-[10px] text-slate-400 mt-0.5">Use 0 para 'Sob Orçamento'</p>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Unidade *</label>
                  <select
                    value={servicoBaseUnidade}
                    onChange={(e) => setServicoBaseUnidade(e.target.value as ServicoExtra['unidade'])}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-medium text-slate-900 focus:ring-2 focus:ring-[#2d5a32]"
                  >
                    <option value="hora">Hora</option>
                    <option value="evento">Evento</option>
                    <option value="processo">Processo</option>
                    <option value="sob_consulta">Sob Consulta</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Descrição Curta *</label>
                <textarea
                  required
                  rows={2}
                  value={servicoBaseDescricao}
                  onChange={(e) => setServicoBaseDescricao(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-medium text-slate-900 focus:ring-2 focus:ring-[#2d5a32]"
                />
              </div>

              <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 text-[11px] text-emerald-800 space-y-1">
                <span className="font-bold flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
                  Atualização em Tempo Real:
                </span>
                <p>
                  Ao salvar, este novo valor/dados será atualizado imediatamente na tabela de Carta Proposta no Gerador de Documentos Oficiais.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setEditingServicoBase(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#2d5a32] hover:bg-[#1f4223] text-white font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  Atualizar e Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirm Exclusion of Base Service */}
      {servicoBaseParaExcluir && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-xl border border-rose-100 text-center">
            <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">Remover Serviço Base?</h3>
              <p className="text-xs text-slate-500 mt-1">
                Tem certeza que deseja remover o serviço <strong className="text-slate-800">"{servicoBaseParaExcluir.nome}"</strong> do Catálogo Base?
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={() => setServicoBaseParaExcluir(null)}
                className="px-4 py-2 border rounded-xl font-bold text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmDeleteServicoBase}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer"
              >
                Sim, Remover
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
