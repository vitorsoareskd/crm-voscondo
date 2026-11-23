import React, { useState, useEffect, useMemo } from 'react';
import { Condominio, MoradorCondominio, UserProfile, VagaDisponivel } from '../../types';
import {
  subscribeToCollection,
  saveDocumentToFirestore,
  deleteDocumentFromFirestore
} from '../../lib/firebase';
import {
  Car,
  Calendar as CalendarIcon,
  MessageCircle,
  CheckCircle2,
  XCircle,
  Clock,
  PlusCircle,
  Trash2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Sparkles,
  Building2,
  Users,
  AlertCircle,
  UserCheck,
  Search
} from 'lucide-react';

interface ParkingProps {
  currentUser: UserProfile;
  condominios?: Condominio[];
}

const NOMES_FICTICIOS_REMOVER = ['Carlos Eduardo', 'Fernanda Lima', 'Roberto Alves'];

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

const formatDateISO = (year: number, monthZeroBased: number, day: number): string => {
  return `${year}-${String(monthZeroBased + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

const formatDateBR = (iso: string): string => {
  if (!iso) return '-';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

const addDaysISO = (iso: string, deltaDays: number): string => {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + deltaDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const calcularDiasEntre = (inicio: string, fim: string): number => {
  if (!inicio || !fim) return 1;
  const d1 = new Date(inicio + 'T00:00:00');
  const d2 = new Date(fim + 'T00:00:00');
  const diff = Math.round((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(1, diff);
};

export const ParkingRentalModule: React.FC<ParkingProps> = ({ currentUser, condominios = [] }) => {
  const hoje = new Date();
  const hojeISO = formatDateISO(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());

  const [condominioSelecionadoId, setCondominioSelecionadoId] = useState<string>(
    currentUser.condominioId || condominios[0]?.id || 'COND-101'
  );

  const condominioAtual = useMemo(() => {
    return condominios.find((c) => c.id === condominioSelecionadoId) || condominios[0] || null;
  }, [condominios, condominioSelecionadoId]);

  // =========================================================================
  // 1. BASE DE MORADORES DA ABA CONFIGURAÇÕES (COM FALLBACK DE BACKUP LOCAL)
  // =========================================================================
  const moradoresDaBase: MoradorCondominio[] = useMemo(() => {
    const listaCondo = Array.isArray(condominioAtual?.moradores) ? condominioAtual!.moradores! : [];
    if (listaCondo.length > 0) return listaCondo;

    try {
      const backupRaw = localStorage.getItem('vos_moradores_backup');
      if (backupRaw && condominioAtual) {
        const backupMap: Record<string, MoradorCondominio[]> = JSON.parse(backupRaw);
        if (Array.isArray(backupMap[condominioAtual.id]) && backupMap[condominioAtual.id].length > 0) {
          return backupMap[condominioAtual.id];
        }
      }
    } catch {}

    // Caso o condomínio selecionado ainda não tenha lista mas outro condomínio tenha moradores importados
    const todosImportados = condominios.flatMap((c) => c.moradores || []);
    return todosImportados;
  }, [condominioAtual, condominios]);

  const [buscaMoradorBase, setBuscaMoradorBase] = useState('');
  const [mostrarPainelMoradoresBase, setMostrarPainelMoradoresBase] = useState(true);

  const moradoresBaseFiltrados = useMemo(() => {
    const q = buscaMoradorBase.toLowerCase().trim();
    if (!q) return moradoresDaBase;
    return moradoresDaBase.filter(
      (m) =>
        m.nomeMorador.toLowerCase().includes(q) ||
        m.unidade.toLowerCase().includes(q) ||
        m.bloco.toLowerCase().includes(q) ||
        (m.vagaGaragem || '').toLowerCase().includes(q)
    );
  }, [moradoresDaBase, buscaMoradorBase]);

  // =========================================================================
  // 2. ESTADO DAS VAGAS (SINCRONIZADO DOCUMENTO A DOCUMENTO NO FIRESTORE)
  // =========================================================================
  const [vagas, setVagas] = useState<VagaDisponivel[]>(() => {
    try {
      const saved = localStorage.getItem('vos_vagas_estacionamento');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((v) => !NOMES_FICTICIOS_REMOVER.includes(v.proprietarioNome));
        }
      }
      return [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const unsub = subscribeToCollection<VagaDisponivel>(
      'vagasEstacionamento',
      (data) => {
        if (Array.isArray(data)) {
          setVagas(data.filter((v) => !NOMES_FICTICIOS_REMOVER.includes(v.proprietarioNome)));
        }
      },
      []
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('vos_vagas_estacionamento', JSON.stringify(vagas));
    } catch {}
  }, [vagas]);

  // Filtra as vagas pertencentes ao condomínio ativo
  const vagasDoCondominio = useMemo(() => {
    if (!condominioAtual) return vagas;
    return vagas.filter((v) => !v.condominioId || v.condominioId === condominioAtual.id);
  }, [vagas, condominioAtual]);

  // Verifica se o usuário atual tem permissão para gerenciar (aprovar/recusar/excluir) uma vaga
  const podeGerenciarVaga = (vaga: VagaDisponivel): boolean => {
    if (currentUser.role === 'vos_adm' || currentUser.role === 'sindico') return true;
    if (vaga.proprietarioId && vaga.proprietarioId === currentUser.uid) return true;
    if (
      vaga.proprietarioNome &&
      currentUser.nome &&
      vaga.proprietarioNome.toLowerCase().trim() === currentUser.nome.toLowerCase().trim()
    ) {
      return true;
    }
    return false;
  };

  // =========================================================================
  // 3. CALENDÁRIO DE SELEÇÃO DE PERÍODO (CHECK-IN E CHECK-OUT)
  // =========================================================================
  const [mesCalendario, setMesCalendario] = useState<number>(hoje.getMonth());
  const [anoCalendario, setAnoCalendario] = useState<number>(hoje.getFullYear());

  const [checkInDate, setCheckInDate] = useState<string>('');
  const [checkOutDate, setCheckOutDate] = useState<string>('');
  const [filtroModalidade, setFiltroModalidade] = useState<'todas' | 'Aluguel' | 'Empréstimo Gratuito'>('todas');

  const handleCliqueDiaCalendario = (isoDate: string) => {
    if (isoDate < hojeISO) return; // Impede selecionar datas passadas
    if (!checkInDate || (checkInDate && checkOutDate)) {
      setCheckInDate(isoDate);
      setCheckOutDate('');
    } else {
      if (isoDate < checkInDate) {
        setCheckOutDate(checkInDate);
        setCheckInDate(isoDate);
      } else {
        setCheckOutDate(isoDate);
      }
    }
  };

  const limparSelecaoCalendario = () => {
    setCheckInDate('');
    setCheckOutDate('');
  };

  const irMesAnterior = () => {
    if (mesCalendario === 0) {
      setMesCalendario(11);
      setAnoCalendario((a) => a - 1);
    } else {
      setMesCalendario((m) => m - 1);
    }
  };

  const irProximoMes = () => {
    if (mesCalendario === 11) {
      setMesCalendario(0);
      setAnoCalendario((a) => a + 1);
    } else {
      setMesCalendario((m) => m + 1);
    }
  };

  const gerarDiasDoMes = (year: number, month: number) => {
    const primeiroDiaSemana = new Date(year, month, 1).getDay();
    const totalDiasMes = new Date(year, month + 1, 0).getDate();
    const cells: (string | null)[] = [];

    for (let i = 0; i < primeiroDiaSemana; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= totalDiasMes; d++) {
      cells.push(formatDateISO(year, month, d));
    }
    return cells;
  };

  const mesSecundario = mesCalendario === 11 ? 0 : mesCalendario + 1;
  const anoSecundario = mesCalendario === 11 ? anoCalendario + 1 : anoCalendario;

  const diasMes1 = useMemo(() => gerarDiasDoMes(anoCalendario, mesCalendario), [anoCalendario, mesCalendario]);
  const diasMes2 = useMemo(() => gerarDiasDoMes(anoSecundario, mesSecundario), [anoSecundario, mesSecundario]);

  const contarVagasNoDia = (isoDate: string): number => {
    return vagasDoCondominio.filter(
      (v) => v.status === 'disponivel' && v.dataInicio <= isoDate && v.dataFim >= isoDate
    ).length;
  };

  const dataInicioFiltro = checkInDate;
  const dataFimFiltro = checkOutDate || checkInDate;
  const quantidadeDiarias = dataInicioFiltro ? calcularDiasEntre(dataInicioFiltro, dataFimFiltro) : 1;

  const vagasMuralDisponiveis = useMemo(() => {
    return vagasDoCondominio.filter((v) => {
      if (v.status !== 'disponivel') return false;
      if (filtroModalidade !== 'todas' && v.tipoModalidade !== filtroModalidade) return false;

      if (dataInicioFiltro) {
        return v.dataInicio <= dataFimFiltro && v.dataFim >= dataInicioFiltro;
      }
      return true;
    });
  }, [vagasDoCondominio, dataInicioFiltro, dataFimFiltro, filtroModalidade]);

  // =========================================================================
  // 4. FORMULÁRIOS DE DISPONIBILIZAR VAGA E ENVIAR PROPOSTA (SEM DADOS FICTÍCIOS)
  // =========================================================================
  const [mostrarFormLiberarVaga, setMostrarFormLiberarVaga] = useState(false);
  const [erroValidacao, setErroValidacao] = useState<string | null>(null);
  const [avisoSucesso, setAvisoSucesso] = useState<string | null>(null);

  const [moradorProprietarioId, setMoradorProprietarioId] = useState<string>('');
  const [numeroVagaCustom, setNumeroVagaCustom] = useState(
    currentUser.role !== 'vos_adm' ? currentUser.vagaVinculada || '' : ''
  );
  const [proprietarioCustomNome, setProprietarioCustomNome] = useState(
    currentUser.role !== 'vos_adm' ? currentUser.nome || '' : ''
  );
  const [proprietarioCustomUnidade, setProprietarioCustomUnidade] = useState(
    currentUser.role !== 'vos_adm' ? currentUser.unidade || '' : ''
  );
  const [proprietarioCustomWpp, setProprietarioCustomWpp] = useState(
    currentUser.role !== 'vos_adm' ? currentUser.whatsapp || '' : ''
  );
  const [novaDataInicio, setNovaDataInicio] = useState(hojeISO);
  const [novaDataFim, setNovaDataFim] = useState(addDaysISO(hojeISO, 7));
  const [novaModalidade, setNovaModalidade] = useState<'Aluguel' | 'Empréstimo Gratuito'>('Aluguel');
  const [novoValor, setNovoValor] = useState<string>('25');

  // Modal de Proposta / Reserva
  const [modalPropostaVaga, setModalPropostaVaga] = useState<VagaDisponivel | null>(null);
  const [moradorSolicitanteId, setMoradorSolicitanteId] = useState<string>('');
  const [solicitanteNome, setSolicitanteNome] = useState(
    currentUser.role !== 'vos_adm' ? currentUser.nome || '' : ''
  );
  const [solicitanteUnidade, setSolicitanteUnidade] = useState(
    currentUser.role !== 'vos_adm' ? currentUser.unidade || '' : ''
  );
  const [solicitanteWhatsapp, setSolicitanteWhatsapp] = useState(
    currentUser.role !== 'vos_adm' ? currentUser.whatsapp || '' : ''
  );
  const [solicitanteInicio, setSolicitanteInicio] = useState('');
  const [solicitanteFim, setSolicitanteFim] = useState('');
  const [placa, setPlaca] = useState('');
  const [obsProposta, setObsProposta] = useState('');

  const formatarUnidadeMorador = (m: MoradorCondominio) => {
    const blocoTxt = m.bloco && m.bloco !== 'Único' ? `${m.bloco} - ` : '';
    return `${blocoTxt}Unid. ${m.unidade} (${m.especificidade})`;
  };

  const obterCodigoVagaMorador = (m: MoradorCondominio) => {
    if (m.vagaGaragem && m.vagaGaragem.trim() !== '') return m.vagaGaragem.trim();
    return `Vaga Unid. ${m.unidade}`;
  };

  // Identifica automaticamente o registro do usuário logado na base de moradores do banco de dados
  const moradorLogadoNaBase = useMemo(() => {
    if (moradoresDaBase.length === 0) return null;
    const emailUser = (currentUser.email || '').trim().toLowerCase();
    const nomeUser = (currentUser.nome || '').trim().toLowerCase();

    return (
      moradoresDaBase.find((m) => m.id === currentUser.uid) ||
      (emailUser
        ? moradoresDaBase.find((m) => (m.email || '').trim().toLowerCase() === emailUser)
        : undefined) ||
      (nomeUser
        ? moradoresDaBase.find((m) => (m.nomeMorador || '').trim().toLowerCase() === nomeUser)
        : undefined) ||
      (currentUser.role === 'vos_adm' ? moradoresDaBase[0] : null) ||
      null
    );
  }, [moradoresDaBase, currentUser]);

  // Sincroniza e pré-preenche automaticamente os dados de vaga e proprietário a partir do banco de dados
  useEffect(() => {
    if (currentUser.role !== 'vos_adm') {
      if (moradorLogadoNaBase) {
        setMoradorProprietarioId(moradorLogadoNaBase.id);
        setNumeroVagaCustom(obterCodigoVagaMorador(moradorLogadoNaBase));
        setProprietarioCustomNome(moradorLogadoNaBase.nomeMorador);
        setProprietarioCustomUnidade(formatarUnidadeMorador(moradorLogadoNaBase));
        setProprietarioCustomWpp(moradorLogadoNaBase.whatsapp || moradorLogadoNaBase.telefone || currentUser.whatsapp || '');

        setMoradorSolicitanteId(moradorLogadoNaBase.id);
        setSolicitanteNome(moradorLogadoNaBase.nomeMorador);
        setSolicitanteUnidade(formatarUnidadeMorador(moradorLogadoNaBase));
        setSolicitanteWhatsapp(moradorLogadoNaBase.whatsapp || moradorLogadoNaBase.telefone || currentUser.whatsapp || '');
      } else {
        setNumeroVagaCustom(currentUser.vagaVinculada || 'Vaga Vinculada');
        setProprietarioCustomNome(currentUser.nome || '');
        setProprietarioCustomUnidade(currentUser.unidade || 'Unidade Condominial');
        setProprietarioCustomWpp(currentUser.whatsapp || '');

        setSolicitanteNome(currentUser.nome || '');
        setSolicitanteUnidade(currentUser.unidade || 'Unidade Condominial');
        setSolicitanteWhatsapp(currentUser.whatsapp || '');
      }
    } else if (!moradorProprietarioId && moradorLogadoNaBase) {
      setMoradorProprietarioId(moradorLogadoNaBase.id);
      setNumeroVagaCustom(obterCodigoVagaMorador(moradorLogadoNaBase));
      setProprietarioCustomNome(moradorLogadoNaBase.nomeMorador);
      setProprietarioCustomUnidade(formatarUnidadeMorador(moradorLogadoNaBase));
      setProprietarioCustomWpp(moradorLogadoNaBase.whatsapp || moradorLogadoNaBase.telefone || '');
    }
  }, [currentUser, moradorLogadoNaBase]);

  const selecionarMoradorComoProprietario = (moradorId: string) => {
    setMoradorProprietarioId(moradorId);
    const m = moradoresDaBase.find((item) => item.id === moradorId);
    if (m) {
      setNumeroVagaCustom(obterCodigoVagaMorador(m));
      setProprietarioCustomNome(m.nomeMorador);
      setProprietarioCustomUnidade(formatarUnidadeMorador(m));
      setProprietarioCustomWpp(m.whatsapp || m.telefone || '');
      setMostrarFormLiberarVaga(true);
      setErroValidacao(null);
    }
  };

  const selecionarMoradorComoSolicitante = (moradorId: string) => {
    setMoradorSolicitanteId(moradorId);
    const m = moradoresDaBase.find((item) => item.id === moradorId);
    if (m) {
      setSolicitanteNome(m.nomeMorador);
      setSolicitanteUnidade(formatarUnidadeMorador(m));
      setSolicitanteWhatsapp(m.whatsapp || m.telefone || '');
    }
  };

  const abrirModalReserva = (vaga: VagaDisponivel) => {
    setModalPropostaVaga(vaga);
    const ini = dataInicioFiltro && dataInicioFiltro >= vaga.dataInicio && dataInicioFiltro <= vaga.dataFim
      ? dataInicioFiltro
      : vaga.dataInicio;
    const fim = dataFimFiltro && dataFimFiltro >= ini && dataFimFiltro <= vaga.dataFim
      ? dataFimFiltro
      : vaga.dataFim;
    setSolicitanteInicio(ini);
    setSolicitanteFim(fim);
    setErroValidacao(null);
  };

  const disponibilizarMinhaVaga = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroValidacao(null);

    if (!numeroVagaCustom.trim() || !proprietarioCustomNome.trim()) {
      setErroValidacao('Selecione um morador da base ou preencha o número da vaga e o nome do proprietário.');
      return;
    }
    if (!novaDataInicio || !novaDataFim) {
      setErroValidacao('Informe a data de início e a data de término.');
      return;
    }
    if (novaDataInicio < hojeISO) {
      setErroValidacao('A data de início não pode ser anterior a hoje.');
      return;
    }
    if (novaDataFim < novaDataInicio) {
      setErroValidacao('A data final deve ser igual ou posterior à data inicial.');
      return;
    }

    // Checagem de conflito de período para a mesma vaga no mesmo condomínio
    const vagaNorm = numeroVagaCustom.trim().toLowerCase();
    const conflito = vagasDoCondominio.find(
      (v) =>
        v.numeroVaga.trim().toLowerCase() === vagaNorm &&
        v.dataInicio <= novaDataFim &&
        v.dataFim >= novaDataInicio
    );
    if (conflito) {
      setErroValidacao(
        `A vaga "${numeroVagaCustom.trim()}" já possui um período cadastrado de ${formatDateBR(conflito.dataInicio)} a ${formatDateBR(conflito.dataFim)}.`
      );
      return;
    }

    const nova: VagaDisponivel = {
      id: `VAGA-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      condominioId: condominioAtual?.id || 'COND-101',
      numeroVaga: numeroVagaCustom.trim(),
      proprietarioId: moradorProprietarioId || currentUser.uid,
      proprietarioNome: proprietarioCustomNome.trim(),
      proprietarioUnidade: proprietarioCustomUnidade.trim() || 'Unidade Condominial',
      proprietarioWhatsapp: proprietarioCustomWpp.trim(),
      tipoModalidade: novaModalidade,
      valorDiaria: novaModalidade === 'Aluguel' ? Math.max(0, Number(novoValor) || 0) : 0,
      dataInicio: novaDataInicio,
      dataFim: novaDataFim,
      status: 'disponivel'
    };

    setVagas((prev) => [nova, ...prev]);
    await saveDocumentToFirestore('vagasEstacionamento', nova);

    setMostrarFormLiberarVaga(false);
    setAvisoSucesso(`Vaga ${nova.numeroVaga} (${nova.proprietarioNome}) publicada com sucesso no calendário!`);
    setTimeout(() => setAvisoSucesso(null), 4000);
  };

  const enviarPropostaSistema = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalPropostaVaga) return;
    setErroValidacao(null);

    if (!solicitanteNome.trim() || !placa.trim()) {
      setErroValidacao('Selecione o morador solicitante (ou informe o nome) e a placa do veículo.');
      return;
    }
    if (solicitanteInicio < modalPropostaVaga.dataInicio || solicitanteFim > modalPropostaVaga.dataFim) {
      setErroValidacao(
        `O período solicitado deve estar dentro da disponibilidade da vaga (${formatDateBR(modalPropostaVaga.dataInicio)} a ${formatDateBR(modalPropostaVaga.dataFim)}).`
      );
      return;
    }
    if (solicitanteFim < solicitanteInicio) {
      setErroValidacao('A data de saída não pode ser anterior à data de entrada.');
      return;
    }

    const diariasSolicitadas = calcularDiasEntre(solicitanteInicio, solicitanteFim);
    const valorTotal =
      modalPropostaVaga.tipoModalidade === 'Aluguel' && modalPropostaVaga.valorDiaria
        ? modalPropostaVaga.valorDiaria * diariasSolicitadas
        : 0;

    const vagaAtualizada: VagaDisponivel = {
      ...modalPropostaVaga,
      status: 'proposta_pendente',
      propostaAtual: {
        solicitanteId: moradorSolicitanteId || currentUser.uid,
        solicitanteNome: solicitanteNome.trim(),
        solicitanteUnidade: solicitanteUnidade.trim() || 'Morador do Condomínio',
        solicitanteWhatsapp: solicitanteWhatsapp.trim(),
        placaVeiculo: placa.toUpperCase().trim(),
        mensagemProposta: obsProposta.trim() || 'Solicitação de reserva pelo calendário do condomínio.',
        dataInicioSolicitada: solicitanteInicio,
        dataFimSolicitada: solicitanteFim,
        quantidadeDiarias: diariasSolicitadas,
        valorTotalProposto: valorTotal
      }
    };

    setVagas((prev) => prev.map((v) => (v.id === modalPropostaVaga.id ? vagaAtualizada : v)));
    await saveDocumentToFirestore('vagasEstacionamento', vagaAtualizada);

    setModalPropostaVaga(null);
    setPlaca('');
    setObsProposta('');
    setAvisoSucesso(
      `Proposta enviada para ${modalPropostaVaga.proprietarioNome} (${formatDateBR(solicitanteInicio)} a ${formatDateBR(solicitanteFim)})!`
    );
    setTimeout(() => setAvisoSucesso(null), 4000);
  };

  // Aprovação com Reserva Parcial Inteligente (libera automaticamente os dias anteriores/posteriores não utilizados)
  const aprovarLiberacaoVaga = async (vagaId: string) => {
    const vaga = vagas.find((v) => v.id === vagaId);
    if (!vaga || !podeGerenciarVaga(vaga)) return;

    const iniReq = vaga.propostaAtual?.dataInicioSolicitada || vaga.dataInicio;
    const fimReq = vaga.propostaAtual?.dataFimSolicitada || vaga.dataFim;

    const vagaOcupada: VagaDisponivel = {
      ...vaga,
      dataInicio: iniReq,
      dataFim: fimReq,
      status: 'ocupada'
    };

    const novasFatiasLivres: VagaDisponivel[] = [];

    // Se sobraram dias livres ANTES do período reservado
    if (vaga.dataInicio < iniReq) {
      const fimAntes = addDaysISO(iniReq, -1);
      if (vaga.dataInicio <= fimAntes) {
        novasFatiasLivres.push({
          ...vaga,
          id: `VAGA-${Date.now()}-A`,
          dataInicio: vaga.dataInicio,
          dataFim: fimAntes,
          status: 'disponivel',
          propostaAtual: undefined
        });
      }
    }

    // Se sobraram dias livres DEPOIS do período reservado
    if (vaga.dataFim > fimReq) {
      const iniDepois = addDaysISO(fimReq, 1);
      if (iniDepois <= vaga.dataFim) {
        novasFatiasLivres.push({
          ...vaga,
          id: `VAGA-${Date.now()}-B`,
          dataInicio: iniDepois,
          dataFim: vaga.dataFim,
          status: 'disponivel',
          propostaAtual: undefined
        });
      }
    }

    setVagas((prev) => [
      ...novasFatiasLivres,
      ...prev.map((v) => (v.id === vagaId ? vagaOcupada : v))
    ]);

    await saveDocumentToFirestore('vagasEstacionamento', vagaOcupada);
    for (const fatia of novasFatiasLivres) {
      await saveDocumentToFirestore('vagasEstacionamento', fatia);
    }

    setAvisoSucesso(
      novasFatiasLivres.length > 0
        ? `Reserva aprovada (${formatDateBR(iniReq)} a ${formatDateBR(fimReq)})! Os demais dias livres da vaga continuam disponíveis no calendário.`
        : `Reserva da vaga ${vaga.numeroVaga} aprovada com sucesso!`
    );
    setTimeout(() => setAvisoSucesso(null), 4500);
  };

  const recusarProposta = async (vagaId: string) => {
    const vaga = vagas.find((v) => v.id === vagaId);
    if (!vaga || !podeGerenciarVaga(vaga)) return;

    const vagaRestaurada: VagaDisponivel = {
      ...vaga,
      status: 'disponivel',
      propostaAtual: undefined
    };

    setVagas((prev) => prev.map((v) => (v.id === vagaId ? vagaRestaurada : v)));
    await saveDocumentToFirestore('vagasEstacionamento', vagaRestaurada);
  };

  const removerVaga = async (vagaId: string) => {
    const vaga = vagas.find((v) => v.id === vagaId);
    if (!vaga || !podeGerenciarVaga(vaga)) return;

    setVagas((prev) => prev.filter((v) => v.id !== vagaId));
    await deleteDocumentFromFirestore('vagasEstacionamento', vagaId);
  };

  const gerarLinkWhatsAppNegociacao = (vaga: VagaDisponivel) => {
    const periodoTexto = dataInicioFiltro
      ? `de ${formatDateBR(dataInicioFiltro)} até ${formatDateBR(dataFimFiltro)} (${quantidadeDiarias} ${quantidadeDiarias === 1 ? 'diária' : 'diárias'})`
      : `de ${formatDateBR(vaga.dataInicio)} até ${formatDateBR(vaga.dataFim)}`;

    const totalEstimado =
      vaga.tipoModalidade === 'Aluguel' && vaga.valorDiaria
        ? ` • Total estimado: R$ ${(vaga.valorDiaria * quantidadeDiarias).toFixed(2)}`
        : ' • Modalidade: Empréstimo Gratuito';

    const texto =
      `🚗 *Reserva de Vaga — ${condominioAtual?.nome || 'Condomínio'}*\n\n` +
      `Olá, *${vaga.proprietarioNome}*! Tudo bem?\n` +
      `Selecionei no calendário do condomínio os dias *${periodoTexto}* e vi que sua vaga *${vaga.numeroVaga}* está disponível${totalEstimado}.\n\n` +
      `Podemos confirmar a utilização da vaga para esses dias?`;

    const foneLimpo = (vaga.proprietarioWhatsapp || '').replace(/\D/g, '');
    return foneLimpo ? `https://wa.me/${foneLimpo}?text=${encodeURIComponent(texto)}` : '#';
  };

  const vagasComPendenciaAprovacao = vagasDoCondominio.filter((v) => v.status === 'proposta_pendente');
  const vagasJaAlugadasHistorico = vagasDoCondominio.filter((v) => v.status === 'ocupada');

  const renderMesCalendario = (tituloMes: string, cells: (string | null)[]) => (
    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs">
      <div className="text-center font-bold text-xs text-[#1c3220] mb-2.5 pb-1.5 border-b border-slate-100">
        {tituloMes}
      </div>

      <div className="grid grid-cols-7 gap-1 text-center mb-1">
        {DIAS_SEMANA.map((d) => (
          <span key={d} className="text-[10px] font-bold text-slate-400 uppercase">
            {d}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {cells.map((iso, idx) => {
          if (!iso) {
            return <div key={`empty-${idx}`} className="h-9" />;
          }

          const diaNum = Number(iso.split('-')[2]);
          const qtdVagasDia = contarVagasNoDia(iso);
          const isPast = iso < hojeISO;
          const isStart = checkInDate === iso;
          const isEnd = checkOutDate === iso;
          const isInRange =
            checkInDate && checkOutDate && iso > checkInDate && iso < checkOutDate;

          return (
            <button
              key={iso}
              type="button"
              disabled={isPast}
              onClick={() => handleCliqueDiaCalendario(iso)}
              className={`h-9 rounded-xl flex flex-col items-center justify-center relative text-xs font-bold transition-all border ${
                isPast
                  ? 'bg-slate-50 text-slate-300 border-transparent cursor-not-allowed'
                  : isStart || isEnd
                  ? 'bg-[#1c3220] text-white border-[#1c3220] shadow-md scale-105 z-10 cursor-pointer'
                  : isInRange
                  ? 'bg-[#e8f0e6] text-[#1c3220] border-emerald-300 cursor-pointer'
                  : qtdVagasDia > 0
                  ? 'bg-[#f8faf6] hover:bg-emerald-50 text-slate-800 border-slate-200 cursor-pointer'
                  : 'bg-white hover:bg-slate-100 text-slate-500 border-transparent cursor-pointer'
              }`}
              title={
                isPast
                  ? 'Data passada'
                  : qtdVagasDia > 0
                  ? `${qtdVagasDia} vaga(s) disponível(is) em ${formatDateBR(iso)}`
                  : `Selecionar ${formatDateBR(iso)}`
              }
            >
              <span>{diaNum}</span>
              {qtdVagasDia > 0 && !isPast && (
                <span
                  className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                    isStart || isEnd ? 'bg-amber-300' : 'bg-[#2d5a32]'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-6 p-6 vos-flyer-white text-slate-900">
      {/* CABEÇALHO DO MÓDULO + SELETOR DE CONDOMÍNIO */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="bg-[#2d5a32] p-2.5 rounded-xl text-white shadow-xs">
            <Car className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#1c3220]">
              Agenda & Aluguel de Vagas de Estacionamento
            </h2>
            <p className="text-xs text-slate-500">
              Integrado à base de moradores da aba Configurações. Selecione os dias de entrada e saída no calendário ou disponibilize uma vaga.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {condominios.length > 1 && (
            <div className="flex items-center gap-1.5 bg-[#f2f5f1] px-3 py-1.5 rounded-xl border border-slate-200">
              <Building2 className="w-4 h-4 text-[#2d5a32]" />
              <select
                value={condominioAtual?.id || ''}
                onChange={(e) => setCondominioSelecionadoId(e.target.value)}
                className="bg-transparent text-xs font-bold text-[#1c3220] outline-hidden cursor-pointer"
              >
                {condominios.map((c) => (
                  <option key={c.id} value={c.id}>
                    [{c.id}] {c.nome}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setMostrarFormLiberarVaga((prev) => !prev);
              setErroValidacao(null);
            }}
            className="px-4 py-2 bg-[#1c3220] hover:bg-[#2d5a32] text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition shadow-xs"
          >
            <PlusCircle className="w-4 h-4 text-emerald-300" />
            <span>{mostrarFormLiberarVaga ? 'Fechar Cadastro de Vaga' : 'Disponibilizar Minha Vaga'}</span>
          </button>
        </div>
      </div>

      {/* FEEDBACKS DE VALIDAÇÃO E SUCESSO */}
      {erroValidacao && (
        <div className="bg-rose-50 border border-rose-300 text-rose-900 px-4 py-3 rounded-2xl text-xs font-bold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{erroValidacao}</span>
          </div>
          <button onClick={() => setErroValidacao(null)} className="text-rose-600 hover:text-rose-900 font-bold cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {avisoSucesso && (
        <div className="bg-emerald-900 text-emerald-50 px-4 py-3 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{avisoSucesso}</span>
          </div>
          <button onClick={() => setAvisoSucesso(null)} className="text-emerald-200 hover:text-white font-bold cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* DIRETÓRIO DE MORADORES & UNIDADES SINCRONIZADOS DA ABA CONFIGURAÇÕES      */}
      {/* (EXCLUSIVO PARA ACESSO VOS ADM)                                           */}
      {/* ========================================================================= */}
      {currentUser.role === 'vos_adm' && (
        <div className="vos-flyer-offwhite p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-[#2d5a32] text-white rounded-xl">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-[#1c3220] uppercase tracking-wider flex items-center gap-2">
                  <span>Moradores & Unidades da Base ({moradoresDaBase.length})</span>
                  <span className="text-[10px] bg-white text-[#2d5a32] px-2 py-0.5 rounded-full border border-[#cdddc9] font-bold">
                    {condominioAtual?.nome}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-600">
                  Clique em qualquer morador cadastrado na aba Configurações para carregar automaticamente seus dados e liberar a vaga.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {moradoresDaBase.length > 0 && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={buscaMoradorBase}
                    onChange={(e) => setBuscaMoradorBase(e.target.value)}
                    placeholder="Filtrar unidade ou morador..."
                    className="pl-8 pr-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 outline-hidden focus:ring-2 focus:ring-[#2d5a32] w-48"
                  />
                </div>
              )}
              <button
                type="button"
                onClick={() => setMostrarPainelMoradoresBase((prev) => !prev)}
                className="px-3 py-1.5 bg-white hover:bg-slate-50 text-[#1c3220] border border-slate-300 rounded-xl text-[11px] font-bold cursor-pointer"
              >
                {mostrarPainelMoradoresBase ? 'Recolher Lista' : `Ver Moradores (${moradoresDaBase.length})`}
              </button>
            </div>
          </div>

          {mostrarPainelMoradoresBase && (
            <>
              {moradoresDaBase.length === 0 ? (
                <div className="bg-white border border-dashed border-slate-300 rounded-xl p-4 text-center text-xs text-slate-600">
                  Nenhum morador importado ainda para <strong>{condominioAtual?.nome}</strong>. Importe ou cole sua planilha na aba{' '}
                  <strong>Controle e Operação → Perfil de Clientes → Configurações</strong> para que todos os moradores apareçam aqui automaticamente.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 max-h-[210px] overflow-y-auto pr-1">
                  {moradoresBaseFiltrados.map((m) => {
                    const codigoVaga = obterCodigoVagaMorador(m);
                    const selecionado = moradorProprietarioId === m.id && mostrarFormLiberarVaga;
                    return (
                      <div
                        key={m.id}
                        onClick={() => selecionarMoradorComoProprietario(m.id)}
                        className={`p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                          selecionado
                            ? 'bg-[#1c3220] text-white border-[#1c3220] shadow-md'
                            : 'bg-white hover:bg-emerald-50/70 text-slate-800 border-slate-200 hover:border-[#2d5a32]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <span
                            className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md ${
                              selecionado ? 'bg-emerald-700 text-white' : 'bg-[#e8f0e6] text-[#1c3220]'
                            }`}
                          >
                            {m.bloco && m.bloco !== 'Único' ? `${m.bloco} • ` : ''}Unid. {m.unidade}
                          </span>
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                              selecionado ? 'bg-white/15 text-emerald-200' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {m.especificidade}
                          </span>
                        </div>

                        <div>
                          <p className={`text-xs font-bold truncate ${selecionado ? 'text-white' : 'text-slate-900'}`}>
                            {m.nomeMorador}
                          </p>
                          <p className={`text-[10px] font-mono truncate ${selecionado ? 'text-emerald-200' : 'text-slate-500'}`}>
                            {codigoVaga} {m.whatsapp ? `• ${m.whatsapp}` : ''}
                          </p>
                        </div>

                        <span
                          className={`text-[10px] font-bold flex items-center gap-1 pt-1 border-t ${
                            selecionado ? 'border-white/15 text-amber-300' : 'border-slate-100 text-[#2d5a32]'
                          }`}
                        >
                          <PlusCircle className="w-3 h-3" />
                          <span>Disponibilizar Vaga →</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* FORMULÁRIO EXPANSÍVEL PARA O PROPRIETÁRIO DISPONIBILIZAR SUA VAGA */}
      {mostrarFormLiberarVaga && (
        <form
          onSubmit={disponibilizarMinhaVaga}
          className="bg-[#f2f5f1] border-2 border-[#2d5a32] p-4 rounded-2xl space-y-3 shadow-sm"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
            <span className="text-xs font-bold text-[#1c3220] uppercase tracking-wider flex items-center gap-1.5">
              <Car className="w-4 h-4 text-[#2d5a32]" />
              <span>Anunciar / Liberar Vaga no Calendário do Condomínio</span>
            </span>

            {currentUser.role === 'vos_adm' && moradoresDaBase.length > 0 && (
              <select
                value={moradorProprietarioId}
                onChange={(e) => selecionarMoradorComoProprietario(e.target.value)}
                className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold text-[#1c3220] cursor-pointer focus:ring-2 focus:ring-[#2d5a32]"
              >
                <option value="">-- Puxar Dados de Morador da Base ({moradoresDaBase.length}) --</option>
                {moradoresDaBase.map((m) => (
                  <option key={m.id} value={m.id}>
                    Unid. {m.unidade} ({m.especificidade}) — {m.nomeMorador} [{obterCodigoVagaMorador(m)}]
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div>
              <label className="text-[11px] font-bold text-slate-700 block mb-1">Nº / Identificação da Vaga *</label>
              <input
                type="text"
                value={numeroVagaCustom}
                readOnly
                disabled
                title="Dado pré-preenchido automaticamente do banco de dados do condomínio"
                className="w-full bg-slate-200/80 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-700 font-bold cursor-not-allowed select-none"
                required
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-700 block mb-1">Proprietário / Morador *</label>
              <input
                type="text"
                value={proprietarioCustomNome}
                readOnly
                disabled
                title="Dado pré-preenchido automaticamente do banco de dados do condomínio"
                className="w-full bg-slate-200/80 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-700 font-semibold cursor-not-allowed select-none"
                required
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-700 block mb-1">Data Início *</label>
              <input
                type="date"
                min={hojeISO}
                value={novaDataInicio}
                onChange={(e) => setNovaDataInicio(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900"
                required
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-700 block mb-1">Data Fim *</label>
              <input
                type="date"
                min={novaDataInicio || hojeISO}
                value={novaDataFim}
                onChange={(e) => setNovaDataFim(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900"
                required
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-700 block mb-1">Modalidade & Diária (R$)</label>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={novaModalidade}
                  onChange={(e) => setNovaModalidade(e.target.value as 'Aluguel' | 'Empréstimo Gratuito')}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-2 text-xs text-slate-900 font-medium"
                >
                  <option value="Aluguel">Aluguel</option>
                  <option value="Empréstimo Gratuito">Gratuito</option>
                </select>
                <input
                  type="number"
                  min="0"
                  disabled={novaModalidade === 'Empréstimo Gratuito'}
                  value={novoValor}
                  onChange={(e) => setNovoValor(e.target.value)}
                  placeholder="R$"
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-2 text-xs text-slate-900 font-mono disabled:opacity-40"
                />
              </div>
            </div>
            <button
              type="submit"
              className="bg-[#2d5a32] hover:bg-[#1f4223] text-white font-bold py-2.5 px-4 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition min-h-[42px] shadow-xs"
            >
              <PlusCircle className="w-4 h-4" /> Publicar Vaga
            </button>
          </div>
        </form>
      )}

      {/* ========================================================================= */}
      {/* SEÇÃO PRINCIPAL: CALENDÁRIO (ESQUERDA) + VAGAS FILTRADAS (DIREITA)        */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* COLUNA ESQUERDA (5 cols): CALENDÁRIO INTERATIVO */}
        <div className="lg:col-span-5 bg-[#f2f5f1] border border-slate-200 rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold text-[#1c3220] uppercase tracking-wider flex items-center gap-1.5">
                <CalendarIcon className="w-4 h-4 text-[#2d5a32]" />
                <span>Selecione os Dias no Calendário</span>
              </h3>
              <p className="text-[11px] text-slate-500">
                Clique no dia de <strong>Entrada (Check-in)</strong> e no dia de <strong>Saída (Check-out)</strong>
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={irMesAnterior}
                className="p-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                title="Mês anterior"
                aria-label="Mês anterior"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={irProximoMes}
                className="p-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                title="Próximo mês"
                aria-label="Próximo mês"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-300 rounded-2xl p-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2 items-center shadow-2xs">
            <div className="px-2.5 py-1.5 sm:py-1 border-b sm:border-b-0 sm:border-r border-slate-200">
              <span className="text-[9px] font-bold uppercase text-slate-400 block">1º Dia (Check-in)</span>
              <span className="text-xs font-bold text-[#1c3220]">
                {checkInDate ? formatDateBR(checkInDate) : 'Selecionar'}
              </span>
            </div>
            <div className="px-2.5 py-1.5 sm:py-1 border-b sm:border-b-0 sm:border-r border-slate-200">
              <span className="text-[9px] font-bold uppercase text-slate-400 block">Último Dia (Check-out)</span>
              <span className="text-xs font-bold text-[#1c3220]">
                {checkOutDate ? formatDateBR(checkOutDate) : checkInDate ? formatDateBR(checkInDate) : 'Selecionar'}
              </span>
            </div>
            <div className="px-2.5 sm:px-2 py-1.5 sm:py-1 flex items-center justify-between">
              <div>
                <span className="text-[9px] font-bold uppercase text-slate-400 block">Período</span>
                <span className="text-xs font-black text-[#2d5a32]">
                  {checkInDate ? `${quantidadeDiarias} ${quantidadeDiarias === 1 ? 'dia' : 'dias'}` : 'Todos'}
                </span>
              </div>
              {checkInDate && (
                <button
                  type="button"
                  onClick={limparSelecaoCalendario}
                  className="p-1 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer"
                  title="Limpar datas selecionadas"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3">
            {renderMesCalendario(`${NOMES_MESES[mesCalendario]} ${anoCalendario}`, diasMes1)}
            {renderMesCalendario(`${NOMES_MESES[mesSecundario]} ${anoSecundario}`, diasMes2)}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-600 pt-1">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#2d5a32]" />
              <span>Dias com vagas livres</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-[#1c3220] inline-block" />
              <span>Check-in / Check-out</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-[#e8f0e6] border border-emerald-300 inline-block" />
              <span>Intervalo escolhido</span>
            </div>
          </div>
        </div>

        {/* COLUNA DIREITA (7 cols): OPÇÕES E VAGAS DISPONÍVEIS */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#1c3220] flex items-center gap-2">
                <span>Vagas Disponíveis ({vagasMuralDisponiveis.length})</span>
                {checkInDate && (
                  <span className="text-[11px] bg-[#e8f0e6] text-[#2d5a32] px-2.5 py-0.5 rounded-full font-bold">
                    {formatDateBR(dataInicioFiltro)} até {formatDateBR(dataFimFiltro)} ({quantidadeDiarias}d)
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-500">
                {checkInDate
                  ? `Mostrando opções disponíveis para os ${quantidadeDiarias} dia(s) selecionados no calendário`
                  : 'Clique nos dias desejados no calendário ao lado para filtrar e calcular o valor total das diárias'}
              </p>
            </div>

            <div className="flex items-center gap-1 bg-[#f2f5f1] p-1 rounded-xl border border-slate-200 shrink-0">
              {(['todas', 'Aluguel', 'Empréstimo Gratuito'] as const).map((mod) => (
                <button
                  key={mod}
                  type="button"
                  onClick={() => setFiltroModalidade(mod)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                    filtroModalidade === mod
                      ? 'bg-[#1c3220] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mod === 'todas' ? 'Todas' : mod === 'Aluguel' ? 'Aluguel' : 'Gratuitas'}
                </button>
              ))}
            </div>
          </div>

          {vagasMuralDisponiveis.length === 0 ? (
            <div className="p-8 text-center border border-dashed border-slate-300 rounded-2xl bg-[#f8faf6] space-y-2">
              <p className="text-xs font-bold text-slate-700">
                Nenhuma vaga anunciada para o filtro/período selecionado.
              </p>
              <p className="text-[11px] text-slate-500">
                Clique em qualquer morador na lista <strong>"Moradores & Unidades da Base"</strong> acima para liberar uma vaga em 1 clique.
              </p>
              {checkInDate && (
                <button
                  type="button"
                  onClick={limparSelecaoCalendario}
                  className="mt-2 px-3 py-1.5 bg-[#2d5a32] text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Ver Todas as Datas
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[540px] overflow-y-auto pr-1">
              {vagasMuralDisponiveis.map((vaga) => {
                const valorTotalPeriodo =
                  vaga.tipoModalidade === 'Aluguel' && vaga.valorDiaria
                    ? vaga.valorDiaria * quantidadeDiarias
                    : 0;
                const podeExcluir = podeGerenciarVaga(vaga);

                return (
                  <div
                    key={vaga.id}
                    className="bg-[#f8faf6] border border-slate-200 hover:border-[#2d5a32] rounded-2xl p-4 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all space-y-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex justify-between items-start gap-2">
                        <span className="text-xs font-bold text-white bg-[#1c3220] px-3 py-1 rounded-xl">
                          {vaga.numeroVaga}
                        </span>
                        <div className="flex items-center gap-1">
                          <span
                            className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold border ${
                              vaga.tipoModalidade === 'Aluguel'
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                : 'bg-blue-100 text-blue-800 border-blue-200'
                            }`}
                          >
                            {vaga.tipoModalidade === 'Aluguel'
                              ? `R$ ${vaga.valorDiaria}/dia`
                              : 'Empréstimo Gratuito'}
                          </span>
                          {podeExcluir && (
                            <button
                              onClick={() => removerVaga(vaga.id)}
                              className="text-slate-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 cursor-pointer"
                              title="Remover anúncio de vaga"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div>
                        <p className="text-sm text-slate-900 font-bold">{vaga.proprietarioNome}</p>
                        <p className="text-xs text-slate-500">{vaga.proprietarioUnidade}</p>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-slate-700 bg-white p-2 rounded-xl border border-slate-200 font-medium">
                        <CalendarIcon className="w-3.5 h-3.5 text-[#2d5a32] shrink-0" />
                        <span>
                          Livre de <strong>{formatDateBR(vaga.dataInicio)}</strong> até{' '}
                          <strong>{formatDateBR(vaga.dataFim)}</strong>
                        </span>
                      </div>

                      <div className="bg-[#e8f0e6] border border-[#2d5a32]/20 p-2.5 rounded-xl flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5 text-[#1c3220] font-semibold">
                          <Sparkles className="w-3.5 h-3.5 text-[#2d5a32]" />
                          <span>
                            {checkInDate
                              ? `${quantidadeDiarias} ${quantidadeDiarias === 1 ? 'diária selecionada' : 'diárias selecionadas'}`
                              : 'Valor por diária'}
                          </span>
                        </div>
                        <span className="font-black text-[#2d5a32] font-mono text-sm">
                          {vaga.tipoModalidade === 'Aluguel'
                            ? `R$ ${valorTotalPeriodo.toFixed(2)}`
                            : 'R$ 0,00 (Grátis)'}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 flex flex-col gap-2">
                      {vaga.proprietarioWhatsapp && (
                        <a
                          href={gerarLinkWhatsAppNegociacao(vaga)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full bg-[#2d5a32] hover:bg-[#1f4223] text-white text-xs font-bold py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition shadow-2xs"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>
                            {checkInDate
                              ? `Reservar (${quantidadeDiarias}d) via WhatsApp`
                              : 'Negociar Vaga no WhatsApp'}
                          </span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => abrirModalReserva(vaga)}
                        className="w-full bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold py-1.5 px-3 rounded-xl transition cursor-pointer"
                      >
                        Reservar / Subir Proposta no Sistema
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* PAINEL DE PENDÊNCIAS DO PROPRIETÁRIO (Aprovar Proposta com Split de Período) */}
      {vagasComPendenciaAprovacao.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-600" /> Propostas Pendentes de Liberação ({vagasComPendenciaAprovacao.length})
          </h3>
          {vagasComPendenciaAprovacao.map((vaga) => {
            const podeAprovar = podeGerenciarVaga(vaga);
            const iniSol = vaga.propostaAtual?.dataInicioSolicitada || vaga.dataInicio;
            const fimSol = vaga.propostaAtual?.dataFimSolicitada || vaga.dataFim;
            return (
              <div
                key={vaga.id}
                className="bg-white p-4 rounded-xl border border-amber-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-2xs"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs bg-amber-100 text-amber-900 px-2.5 py-0.5 rounded-full font-bold">
                      {vaga.numeroVaga} • Proprietário: {vaga.proprietarioNome}
                    </span>
                    <span className="text-xs bg-emerald-50 text-[#2d5a32] border border-emerald-200 px-2.5 py-0.5 rounded-full font-bold">
                      Período Solicitado: {formatDateBR(iniSol)} a {formatDateBR(fimSol)} ({vaga.propostaAtual?.quantidadeDiarias || 1}d)
                    </span>
                  </div>
                  <p className="text-sm font-medium mt-1.5 text-slate-800">
                    Solicitante: <strong className="text-slate-900">{vaga.propostaAtual?.solicitanteNome}</strong> (
                    {vaga.propostaAtual?.solicitanteUnidade}) — Placa:{' '}
                    <span className="text-[#2d5a32] font-mono font-bold">{vaga.propostaAtual?.placaVeiculo}</span>
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5 italic">"{vaga.propostaAtual?.mensagemProposta}"</p>
                </div>
                {podeAprovar ? (
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => aprovarLiberacaoVaga(vaga.id)}
                      className="bg-[#2d5a32] hover:bg-[#1f4223] text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer transition"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Aprovar Reserva
                    </button>
                    <button
                      onClick={() => recusarProposta(vaga.id)}
                      className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer transition"
                    >
                      <XCircle className="w-4 h-4" /> Recusar
                    </button>
                  </div>
                ) : (
                  <span className="text-xs font-semibold text-amber-800 bg-amber-100/80 px-3 py-1.5 rounded-xl">
                    Aguardando aprovação de {vaga.proprietarioNome}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* HISTÓRICO DE VAGAS APROVADAS */}
      {vagasJaAlugadasHistorico.length > 0 && (
        <div className="pt-4 border-t border-slate-200">
          <h4 className="text-xs font-bold text-slate-500 uppercase mb-2">
            Vagas Reservadas / Confirmadas no Período ({vagasJaAlugadasHistorico.length})
          </h4>
          <div className="space-y-2">
            {vagasJaAlugadasHistorico.map((v) => (
              <div
                key={v.id}
                className="text-xs bg-[#f2f5f1] border border-slate-200 p-3 rounded-xl flex flex-wrap justify-between items-center gap-2 text-slate-700"
              >
                <span>
                  <strong>{v.numeroVaga}</strong> ({v.proprietarioNome}) reservada para{' '}
                  <strong>{v.propostaAtual?.solicitanteNome}</strong> ({v.propostaAtual?.solicitanteUnidade} • Placa:{' '}
                  <span className="font-mono font-bold">{v.propostaAtual?.placaVeiculo}</span>)
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[#2d5a32] font-bold">
                    Confirmada ({formatDateBR(v.dataInicio)} a {formatDateBR(v.dataFim)})
                  </span>
                  {podeGerenciarVaga(v) && (
                    <button
                      onClick={() => removerVaga(v.id)}
                      className="text-slate-400 hover:text-rose-600 p-1 rounded cursor-pointer"
                      title="Remover registro"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL PARA SUBIR PROPOSTA NO SISTEMA (COM SELETOR DE MORADOR DA BASE) */}
      {modalPropostaVaga && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
          <form
            onSubmit={enviarPropostaSistema}
            className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 max-w-lg w-full max-h-[90dvh] overflow-y-auto space-y-4 shadow-xl"
          >
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#1c3220]">
                Reservar Vaga — {modalPropostaVaga.numeroVaga}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Proprietário: <strong className="text-slate-900">{modalPropostaVaga.proprietarioNome}</strong> (
                {modalPropostaVaga.proprietarioUnidade}) • Disponível de{' '}
                <strong>{formatDateBR(modalPropostaVaga.dataInicio)}</strong> a{' '}
                <strong>{formatDateBR(modalPropostaVaga.dataFim)}</strong>
              </p>
            </div>

            {currentUser.role === 'vos_adm' && moradoresDaBase.length > 0 && (
              <div className="bg-[#f4f7f2] p-3 rounded-xl border border-[#cdddc9] space-y-1.5">
                <label className="text-[11px] font-bold text-[#1c3220] flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[#2d5a32]" />
                  <span>Selecionar Morador Solicitante (Base da Aba Configurações):</span>
                </label>
                <select
                  value={moradorSolicitanteId}
                  onChange={(e) => selecionarMoradorComoSolicitante(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-900 cursor-pointer"
                >
                  <option value="">-- Escolha seu nome/unidade na lista do condomínio --</option>
                  {moradoresDaBase.map((m) => (
                    <option key={m.id} value={m.id}>
                      Unid. {m.unidade} ({m.especificidade}) — {m.nomeMorador}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Nome do Solicitante *</label>
                <input
                  type="text"
                  required
                  value={solicitanteNome}
                  onChange={(e) => setSolicitanteNome(e.target.value)}
                  placeholder="Nome do morador"
                  className="w-full bg-[#f8faf6] border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Unidade / Bloco *</label>
                <input
                  type="text"
                  required
                  value={solicitanteUnidade}
                  onChange={(e) => setSolicitanteUnidade(e.target.value)}
                  placeholder="Ex: Unid. 102 (Inquilino)"
                  className="w-full bg-[#f8faf6] border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">1º Dia (Entrada) *</label>
                <input
                  type="date"
                  required
                  min={modalPropostaVaga.dataInicio}
                  max={modalPropostaVaga.dataFim}
                  value={solicitanteInicio}
                  onChange={(e) => setSolicitanteInicio(e.target.value)}
                  className="w-full bg-[#f8faf6] border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Último Dia (Saída) *</label>
                <input
                  type="date"
                  required
                  min={solicitanteInicio || modalPropostaVaga.dataInicio}
                  max={modalPropostaVaga.dataFim}
                  value={solicitanteFim}
                  onChange={(e) => setSolicitanteFim(e.target.value)}
                  className="w-full bg-[#f8faf6] border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Placa do Veículo *</label>
                <input
                  type="text"
                  required
                  placeholder="ABC-1D23"
                  value={placa}
                  onChange={(e) => setPlaca(e.target.value)}
                  className="w-full bg-[#f8faf6] border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 font-mono uppercase"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Observações / Horários</label>
              <textarea
                rows={2}
                placeholder="Ex: Utilizarei nos dias selecionados. Pagamento via PIX."
                value={obsProposta}
                onChange={(e) => setObsProposta(e.target.value)}
                className="w-full bg-[#f8faf6] border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalPropostaVaga(null)}
                className="px-4 py-2 text-xs font-bold border border-slate-300 text-slate-600 hover:bg-slate-50 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-bold bg-[#2d5a32] hover:bg-[#1f4223] text-white rounded-xl cursor-pointer shadow-xs"
              >
                Confirmar Solicitação de Reserva
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
