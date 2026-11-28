import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ChamadoBot, Condominio, MoradorCondominio, SindicoBotConfig, UserProfile } from '../../types';
import {
  subscribeToCollection,
  saveDocumentToFirestore,
  deleteDocumentFromFirestore,
  uploadEvidenciaToStorage
} from '../../lib/firebase';
import {
  Bot,
  Send,
  UserCog,
  CheckCircle,
  ExternalLink,
  Trash2,
  Phone,
  MessageSquare,
  AlertTriangle,
  Paperclip,
  Image as ImageIcon,
  CheckCircle2,
  ArrowRight,
  RotateCcw,
  ShieldCheck,
  User,
  Building2,
  Sparkles,
  FileText,
  Copy,
  Share2,
  Link2,
  Headset,
  MessageCircle
} from 'lucide-react';

interface BotProps {
  currentUser: UserProfile;
  condominios?: Condominio[];
}

const INITIAL_CHAMADOS: ChamadoBot[] = [];

const DEFAULT_CONFIG: SindicoBotConfig = {
  id: 'cfg-bot-01',
  condominioId: 'COND-101',
  condominioNome: 'Residencial Cabral Cruz',
  whatsappSindicoBot: '5541998508290',
  nomeAssistente: 'Bot da Sindicância VOS',
  apiStatus: 'conectado',
  autoDisparoWpp: true,
  metaPhoneNumberId: '',
  metaTemplateReclamacao: 'aviso_reclamacao_condominio',
  metaTemplateIdioma: 'pt_BR'
};

const WEBHOOK_URL_META =
  'https://southamerica-east1-vos-condominios.cloudfunctions.net/whatsappWebhook';

export const SindicoBotModule: React.FC<BotProps> = ({ currentUser, condominios = [] }) => {
  const isSindicoOrAdm = currentUser.role === 'vos_adm' || currentUser.role === 'sindico';

  // =========================================================================
  // 1. ESTADO DOS CHAMADOS (SINCRONIZADO DOCUMENTO A DOCUMENTO NO FIRESTORE)
  // =========================================================================
  const [chamados, setChamados] = useState<ChamadoBot[]>(() => {
    try {
      const saved = localStorage.getItem('vos_chamados_bot');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      return INITIAL_CHAMADOS;
    } catch {
      return INITIAL_CHAMADOS;
    }
  });

  useEffect(() => {
    const unsub = subscribeToCollection<ChamadoBot>('chamadosBot', (data) => setChamados(data), INITIAL_CHAMADOS);
    return () => unsub();
  }, []);

  // Assinatura em tempo real do controle de tokens e trava do condomínio
  const [controlesTokens, setControlesTokens] = useState<Array<{
    id: string;
    condominioId?: string;
    wppAtivo?: boolean;
    wppBloqueado?: boolean;
    travarAoZerarTokens?: boolean;
    tokensComprados?: number;
    mensagensApiDisparadas?: number;
    mensagensEnviadasManual?: number;
  }>>(() => {
    try {
      const saved = localStorage.getItem('vos_controle_clientes_saude');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    const unsub = subscribeToCollection<any>('controleClientesSaude', (data) => setControlesTokens(data), []);
    return () => unsub();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('vos_chamados_bot', JSON.stringify(chamados));
    } catch {}
  }, [chamados]);

  // =========================================================================
  // 2. CONFIGURAÇÃO DA API WHATSAPP DO SÍNDICO (SINCRONIZADA NO FIRESTORE)
  // =========================================================================
  const [botConfig, setBotConfig] = useState<SindicoBotConfig>(() => {
    try {
      const saved = localStorage.getItem('vos_sindico_bot_config');
      if (saved) {
        return JSON.parse(saved);
      }
      const condoPadrao = condominios[0];
      return {
        ...DEFAULT_CONFIG,
        condominioId: currentUser.condominioId || condoPadrao?.id || 'COND-101',
        condominioNome: currentUser.condominioNome || condoPadrao?.nome || 'Residencial Cabral Cruz',
        whatsappSindicoBot:
          (condoPadrao?.numeroCondominio || currentUser.whatsapp || '5541998508290').replace(/\D/g, '') ||
          '5541998508290'
      };
    } catch {
      return DEFAULT_CONFIG;
    }
  });

  useEffect(() => {
    const unsub = subscribeToCollection<SindicoBotConfig>(
      'sindicoBotConfig',
      (list) => {
        if (Array.isArray(list) && list.length > 0) {
          const cfg = list.find((c) => c.id === 'cfg-bot-01') || list[0];
          if (cfg) {
            setBotConfig(cfg);
            try {
              localStorage.setItem('vos_sindico_bot_config', JSON.stringify(cfg));
            } catch {}
          }
        }
      },
      []
    );
    return () => unsub();
  }, []);

  const [configSavedNotice, setConfigSavedNotice] = useState(false);
  const [copiedLinkNotice, setCopiedLinkNotice] = useState<string | null>(null);
  const [uploadingEvidencia, setUploadingEvidencia] = useState(false);

  const handleSaveApiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const cfgToSave: SindicoBotConfig = { ...botConfig, id: botConfig.id || 'cfg-bot-01' };
      localStorage.setItem('vos_sindico_bot_config', JSON.stringify(cfgToSave));
      await saveDocumentToFirestore('sindicoBotConfig', cfgToSave);
      setConfigSavedNotice(true);
      setTimeout(() => setConfigSavedNotice(false), 3500);
    } catch {}
  };

  // Links de Acionamento Gratuito (Custo R$ 0,00)
  const linkPortalBotMorador = `${window.location.origin}/?bot=1`;
  const textoConviteGrupoWpp =
    `🤖 *Central Digital do Síndico — ${botConfig.condominioNome}*\n\n` +
    `Olá, moradores! Acesse nosso Chatbot oficial para:\n` +
    `*1️⃣ Feedback* (Sugestões e elogios)\n` +
    `*2️⃣ Reclamação* (Fluxo em 4 passos com evidência e mediação amigável)\n` +
    `*3️⃣ Falar com o Síndico* (Atendimento direto)\n\n` +
    `👉 Acesse aqui: ${linkPortalBotMorador}`;

  const copiarTexto = (texto: string, label: string) => {
    navigator.clipboard.writeText(texto);
    setCopiedLinkNotice(label);
    setTimeout(() => setCopiedLinkNotice(null), 3000);
  };

  // =========================================================================
  // 3. ESTADO DO CHATBOT INTERATIVO (3 OPÇÕES INICIAIS)
  // =========================================================================
  const [modoChat, setModoChat] = useState<'menu' | 'feedback' | 'reclamacao' | 'falar_sindico'>('menu');
  const [passoReclamacao, setPassoReclamacao] = useState<1 | 2 | 3 | 4>(1);

  // Dados do Remetente (Morador que está enviando)
  const [remetenteNome, setRemetenteNome] = useState(currentUser.nome || 'Morador');
  const [remetenteUnidade, setRemetenteUnidade] = useState(currentUser.unidade || 'Bloco A - Apto 101');
  const [remetenteWhatsapp, setRemetenteWhatsapp] = useState(currentUser.whatsapp || '');

  // Opção 1: Feedback
  const [feedbackTexto, setFeedbackTexto] = useState('');
  const [feedbackEnviadoSucesso, setFeedbackEnviadoSucesso] = useState(false);

  // Opção 2: Reclamação em 4 Passos
  // Passo 1: Escrever a mensagem
  const [categoria, setCategoria] = useState<ChamadoBot['categoria']>('Barulho/Silêncio');
  const [relatoReclamacao, setRelatoReclamacao] = useState('');

  // Passo 2: Destinar a alguém (Número e Bloco do destinatário + Nome e WhatsApp)
  const [blocoDestino, setBlocoDestino] = useState('');
  const [numeroDestino, setNumeroDestino] = useState('');
  const [moradorAcusadoNome, setMoradorAcusadoNome] = useState('');
  const [moradorAcusadoWhatsapp, setMoradorAcusadoWhatsapp] = useState('');

  // Todos os moradores importados da planilha Excel / Aba Configurações (com fallback de backup local)
  const todosMoradoresImportados: MoradorCondominio[] = useMemo(() => {
    const condoAtivo =
      condominios.find((c) => c.id === botConfig.condominioId || c.nome === botConfig.condominioNome) ||
      condominios[0];

    if (condoAtivo && Array.isArray(condoAtivo.moradores) && condoAtivo.moradores.length > 0) {
      return condoAtivo.moradores;
    }

    try {
      const backupRaw = localStorage.getItem('vos_moradores_backup');
      if (backupRaw) {
        const backupMap: Record<string, MoradorCondominio[]> = JSON.parse(backupRaw);
        if (condoAtivo && Array.isArray(backupMap[condoAtivo.id]) && backupMap[condoAtivo.id].length > 0) {
          return backupMap[condoAtivo.id];
        }
        const todosBackup = Object.values(backupMap).flat();
        if (todosBackup.length > 0) return todosBackup;
      }
    } catch {}

    return condominios.flatMap((c) => c.moradores || []);
  }, [condominios, botConfig.condominioId, botConfig.condominioNome]);

  // Identifica automaticamente o registro do usuário logado na base de moradores do banco de dados
  const moradorLogadoNaBase = useMemo(() => {
    if (todosMoradoresImportados.length === 0) return null;
    const emailUser = (currentUser.email || '').trim().toLowerCase();
    const nomeUser = (currentUser.nome || '').trim().toLowerCase();

    return (
      todosMoradoresImportados.find((m) => m.id === currentUser.uid) ||
      (emailUser
        ? todosMoradoresImportados.find((m) => (m.email || '').trim().toLowerCase() === emailUser)
        : undefined) ||
      (nomeUser
        ? todosMoradoresImportados.find((m) => (m.nomeMorador || '').trim().toLowerCase() === nomeUser)
        : undefined) ||
      (currentUser.role === 'vos_adm' ? todosMoradoresImportados[0] : null) ||
      null
    );
  }, [todosMoradoresImportados, currentUser]);

  // Pré-preenche automaticamente a Identificação do Remetente com os dados do banco de dados
  useEffect(() => {
    if (moradorLogadoNaBase) {
      const blocoPrefix =
        moradorLogadoNaBase.bloco && moradorLogadoNaBase.bloco !== 'Único'
          ? `${moradorLogadoNaBase.bloco} - `
          : '';
      setRemetenteNome(moradorLogadoNaBase.nomeMorador);
      setRemetenteUnidade(`${blocoPrefix}Unid. ${moradorLogadoNaBase.unidade} (${moradorLogadoNaBase.especificidade})`);
      setRemetenteWhatsapp(moradorLogadoNaBase.whatsapp || moradorLogadoNaBase.telefone || currentUser.whatsapp || '');
    } else {
      setRemetenteNome(currentUser.nome || 'Morador');
      setRemetenteUnidade(currentUser.unidade || 'Unidade Condominial');
      setRemetenteWhatsapp(currentUser.whatsapp || '');
    }
  }, [moradorLogadoNaBase, currentUser]);

  const gerarIdProtocoloUnico = (prefixo: 'FB' | 'REC' | 'SIND') => {
    const sufixo = Math.random().toString(36).slice(2, 5).toUpperCase();
    return `${prefixo}-${Date.now().toString().slice(-4)}${sufixo}`;
  };

  // Auto-preencher Nome e WhatsApp do Destinatário quando o morador digita Bloco/Unidade no Passo 2
  useEffect(() => {
    if (!numeroDestino.trim() || todosMoradoresImportados.length === 0) return;
    const alvoUnidade = numeroDestino.toLowerCase().replace(/^(?:apto|apartamento|unidade|unid\.?|ap\.?)\s*/i, '').trim();
    const alvoBloco = blocoDestino.toLowerCase().replace(/^(?:bloco|torre|quadra|bl\.?)\s*/i, '').trim();

    const encontrado = todosMoradoresImportados.find((m) => {
      const mUnid = (m.unidade || '').toLowerCase().replace(/^(?:apto|apartamento|unidade|unid\.?|ap\.?)\s*/i, '').trim();
      const matchUnidade =
        mUnid === alvoUnidade ||
        mUnid.split(/[,;/\s]+/).filter(Boolean).includes(alvoUnidade);

      const mBlocoLimpo = (m.bloco || '').toLowerCase().replace(/^(?:bloco|torre|quadra|bl\.?)\s*/i, '').trim();
      const matchBloco =
        !alvoBloco ||
        mBlocoLimpo === 'único' ||
        mBlocoLimpo === 'unico' ||
        mBlocoLimpo.includes(alvoBloco) ||
        alvoBloco.includes(mBlocoLimpo);

      return matchUnidade && matchBloco;
    });
    if (encontrado) {
      if (encontrado.nomeMorador) setMoradorAcusadoNome(encontrado.nomeMorador);
      if (encontrado.whatsapp) setMoradorAcusadoWhatsapp(encontrado.whatsapp);
    }
  }, [blocoDestino, numeroDestino, condominios]);

  // Passo 3: Enviar Evidência (Foto, Vídeo, Áudio ou Documento)
  const [evidenciaNome, setEvidenciaNome] = useState('');
  const [evidenciaUrl, setEvidenciaUrl] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Opção 3: Falar com Síndico
  const [assuntoSindico, setAssuntoSindico] = useState('');
  const [urgenciaSindico, setUrgenciaSindico] = useState<'Normal' | 'Urgente'>('Normal');

  // Filtro da Central de Registros
  const [filtroCentral, setFiltroCentral] = useState<'todos' | 'reclamacao' | 'feedback' | 'falar_sindico'>('todos');

  // =========================================================================
  // 4. FUNÇÕES DE MENSAGEM NO WHATSAPP (WA.ME CUSTO R$ 0,00)
  // =========================================================================
  // Aviso amigável para o morador destinatário da reclamação (Opção 2)
  const gerarMensagemAmigavelWhatsApp = (c: ChamadoBot) => {
    const condominio = botConfig.condominioNome || currentUser.condominioNome || 'Residencial Cabral Cruz';
    const destinoFormatado =
      c.blocoDestino || c.numeroDestino
        ? `Bloco ${c.blocoDestino || '-'} • Unidade ${c.numeroDestino || '-'}`
        : c.unidadeAcusada;

    const msg =
      `🤖 *${botConfig.nomeAssistente} — ${condominio}*\n\n` +
      `Olá, *${c.moradorAcusadoNome || 'Morador(a)'}* (${destinoFormatado}), tudo bem?\n\n` +
      `Informamos que foi registrada uma reclamação referente à sua unidade (*${c.categoria}*):\n` +
      `💬 _"${c.relato}"_\n` +
      `${c.evidenciaNome ? `📎 *Evidência anexada para análise:* ${c.evidenciaNome}\n` : ''}\n` +
      `🔍 *Análise da Sindicância:* O ocorrido será analisado pela administração/sindicância. Caso comprovada a infração conforme o Regimento Interno, a unidade estará sujeita a autuação/penalidades previstas na convenção.\n\n` +
      `Caso queira enviar sua versão ou esclarecimento diretamente ao Síndico (${botConfig.whatsappSindicoBot}), basta responder esta mensagem.`;

    const foneLimpo = (c.moradorAcusadoWhatsapp || botConfig.whatsappSindicoBot).replace(/\D/g, '');
    return `https://wa.me/${foneLimpo}?text=${encodeURIComponent(msg)}`;
  };

  // Resposta do Síndico para o Morador Remetente (Opção 1 ou Opção 3)
  const gerarLinkRespostaAoMorador = (c: ChamadoBot) => {
    const condominio = botConfig.condominioNome || currentUser.condominioNome || 'Residencial Cabral Cruz';
    const msg =
      `👋 Olá, *${c.reclamanteNome}* (${c.reclamanteUnidade})!\n` +
      `Aqui é o Síndico do *${condominio}* referente ao protocolo *${c.id}* enviado no Chatbot:\n` +
      `_"${c.relato}"_\n\n` +
      `Como posso ajudar?`;
    const foneLimpo = (c.reclamanteWhatsapp || '').replace(/\D/g, '');
    return `https://wa.me/${foneLimpo}?text=${encodeURIComponent(msg)}`;
  };

  // Opção 1: Enviar Feedback
  const handleEnviarFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackTexto.trim()) return;

    const novoFeedback: ChamadoBot = {
      id: gerarIdProtocoloUnico('FB'),
      condominioId: botConfig.condominioId || currentUser.condominioId || 'COND-101',
      tipo: 'feedback',
      reclamanteNome: remetenteNome.trim() || currentUser.nome,
      reclamanteUnidade: remetenteUnidade.trim() || 'Condômino',
      reclamanteWhatsapp: remetenteWhatsapp.trim(),
      unidadeAcusada: 'Sindicância / Administração',
      moradorAcusadoNome: `Síndico (${botConfig.whatsappSindicoBot})`,
      moradorAcusadoWhatsapp: botConfig.whatsappSindicoBot,
      categoria: 'Feedback/Sugestão',
      relato: feedbackTexto.trim(),
      status: 'aguardando_sindico',
      notificacaoWppEnviada: true,
      precisaAtendimentoHumano: false,
      criadoEm: new Date().toLocaleString('pt-BR')
    };

    setChamados((prev) => [novoFeedback, ...prev]);
    await saveDocumentToFirestore('chamadosBot', novoFeedback);

    setFeedbackTexto('');
    setFeedbackEnviadoSucesso(true);
    setTimeout(() => {
      setFeedbackEnviadoSucesso(false);
      setModoChat('menu');
    }, 2200);
  };

  // Opção 2: Upload real de arquivo de evidência (Passo 3) no Firebase Storage com fallback DataURL
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEvidenciaNome(file.name);
    setUploadingEvidencia(true);
    try {
      const url = await uploadEvidenciaToStorage(file, 'evidencias_bot');
      setEvidenciaUrl(url);
    } finally {
      setUploadingEvidencia(false);
    }
  };

  // Opção 2: Concluir Reclamação no Passo 4
  const handleConcluirReclamacao = async (abrirWaMeAgora: boolean) => {
    const unidadeDestinoCompleta = `Bloco ${blocoDestino.trim() || 'Único'} - Unid. ${numeroDestino.trim() || 'S/N'}`;

    const novaReclamacao: ChamadoBot = {
      id: gerarIdProtocoloUnico('REC'),
      condominioId: botConfig.condominioId || currentUser.condominioId || 'COND-101',
      tipo: 'reclamacao',
      reclamanteNome: remetenteNome.trim() || currentUser.nome,
      reclamanteUnidade: remetenteUnidade.trim() || 'Unidade não informada',
      reclamanteWhatsapp: remetenteWhatsapp.trim(),
      blocoDestino: blocoDestino.trim() || 'Único',
      numeroDestino: numeroDestino.trim(),
      unidadeAcusada: unidadeDestinoCompleta,
      moradorAcusadoNome: moradorAcusadoNome.trim() || `Responsável (${unidadeDestinoCompleta})`,
      moradorAcusadoWhatsapp: moradorAcusadoWhatsapp.trim() || botConfig.whatsappSindicoBot,
      categoria,
      relato: relatoReclamacao.trim(),
      evidenciaNome: evidenciaNome.trim() || 'Evidência encaminhada pelo morador',
      evidenciaUrl: evidenciaUrl || undefined,
      status: abrirWaMeAgora ? 'notificado_bot' : 'aguardando_sindico',
      notificacaoWppEnviada: abrirWaMeAgora,
      precisaAtendimentoHumano: !abrirWaMeAgora,
      criadoEm: new Date().toLocaleString('pt-BR')
    };

    setChamados((prev) => [novaReclamacao, ...prev]);
    await saveDocumentToFirestore('chamadosBot', novaReclamacao);

    if (abrirWaMeAgora) {
      window.open(gerarMensagemAmigavelWhatsApp(novaReclamacao), '_blank');
    }

    // Limpar campos e voltar ao menu
    setRelatoReclamacao('');
    setBlocoDestino('');
    setNumeroDestino('');
    setMoradorAcusadoNome('');
    setMoradorAcusadoWhatsapp('');
    setEvidenciaNome('');
    setEvidenciaUrl('');
    setPassoReclamacao(1);
    setModoChat('menu');
  };

  // Opção 3: Falar Diretamente com o Síndico (Registra no Painel e Abre Conversa Direta no WhatsApp do Síndico)
  const handleFalarComSindico = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assuntoSindico.trim()) return;

    const novoAtendimento: ChamadoBot = {
      id: gerarIdProtocoloUnico('SIND'),
      condominioId: botConfig.condominioId || currentUser.condominioId || 'COND-101',
      tipo: 'falar_sindico',
      reclamanteNome: remetenteNome.trim() || currentUser.nome,
      reclamanteUnidade: remetenteUnidade.trim() || 'Condômino',
      reclamanteWhatsapp: remetenteWhatsapp.trim(),
      unidadeAcusada: 'Atendimento Direto c/ Síndico',
      moradorAcusadoNome: `Síndico (${botConfig.whatsappSindicoBot})`,
      moradorAcusadoWhatsapp: botConfig.whatsappSindicoBot,
      categoria: 'Atendimento Direto c/ Síndico',
      relato: `[Prioridade: ${urgenciaSindico}] ${assuntoSindico.trim()}`,
      status: 'aguardando_sindico',
      notificacaoWppEnviada: true,
      precisaAtendimentoHumano: true,
      criadoEm: new Date().toLocaleString('pt-BR')
    };

    setChamados((prev) => [novoAtendimento, ...prev]);
    await saveDocumentToFirestore('chamadosBot', novoAtendimento);

    const foneSindico = botConfig.whatsappSindicoBot.replace(/\D/g, '');
    const msgParaSindico =
      `👋 *Atendimento Direto com o Síndico — ${botConfig.condominioNome}*\n\n` +
      `👤 *Morador (Remetente):* ${novoAtendimento.reclamanteNome}\n` +
      `🏢 *Unidade / Bloco:* ${novoAtendimento.reclamanteUnidade}\n` +
      `⚡ *Prioridade:* ${urgenciaSindico}\n` +
      `📋 *Protocolo:* ${novoAtendimento.id}\n\n` +
      `💬 *Assunto:* "${assuntoSindico.trim()}"`;

    window.open(`https://wa.me/${foneSindico}?text=${encodeURIComponent(msgParaSindico)}`, '_blank');

    setAssuntoSindico('');
    setUrgenciaSindico('Normal');
    setModoChat('menu');
  };

  const marcarNotificadoWpp = async (id: string) => {
    const alvo = chamados.find((c) => c.id === id);
    if (!alvo) return;
    const atualizado: ChamadoBot = {
      ...alvo,
      status: 'notificado_bot',
      notificacaoWppEnviada: true,
      precisaAtendimentoHumano: false
    };
    setChamados((prev) => prev.map((c) => (c.id === id ? atualizado : c)));
    await saveDocumentToFirestore('chamadosBot', atualizado);
  };

  const escalarParaSindico = async (id: string) => {
    const alvo = chamados.find((c) => c.id === id);
    if (!alvo) return;
    const atualizado: ChamadoBot = {
      ...alvo,
      status: 'aguardando_sindico',
      precisaAtendimentoHumano: true
    };
    setChamados((prev) => prev.map((c) => (c.id === id ? atualizado : c)));
    await saveDocumentToFirestore('chamadosBot', atualizado);
  };

  const marcarComoResolvido = async (id: string) => {
    const alvo = chamados.find((c) => c.id === id);
    if (!alvo) return;
    const atualizado: ChamadoBot = {
      ...alvo,
      status: 'resolvido',
      precisaAtendimentoHumano: false
    };
    setChamados((prev) => prev.map((c) => (c.id === id ? atualizado : c)));
    await saveDocumentToFirestore('chamadosBot', atualizado);
  };

  const removerChamado = async (id: string) => {
    if (!isSindicoOrAdm) return;
    setChamados((prev) => prev.filter((c) => c.id !== id));
    await deleteDocumentFromFirestore('chamadosBot', id);
  };

  // Isolamento estrito por condomínio + visão de morador
  const chamadosVisiveisPerfil = useMemo(() => {
    const condoIdUsuario = currentUser.condominioId || botConfig.condominioId;
    const filtradosPorCondo =
      currentUser.role === 'vos_adm'
        ? chamados
        : chamados.filter((c) => !c.condominioId || c.condominioId === condoIdUsuario);

    if (isSindicoOrAdm) return filtradosPorCondo;
    const nomeNorm = (remetenteNome || currentUser.nome || '').toLowerCase().trim();
    const unidNorm = (remetenteUnidade || currentUser.unidade || '').toLowerCase().trim();
    return filtradosPorCondo.filter(
      (c) =>
        (nomeNorm && c.reclamanteNome.toLowerCase().trim() === nomeNorm) ||
        (unidNorm && c.reclamanteUnidade.toLowerCase().trim() === unidNorm)
    );
  }, [chamados, isSindicoOrAdm, remetenteNome, remetenteUnidade, currentUser, botConfig.condominioId]);

  const [filtroStatusKanban, setFiltroStatusKanban] = useState<'todos' | 'pendentes' | 'com_anexo' | 'resolvidos'>('todos');
  const [mostrarSimulador, setMostrarSimulador] = useState(false);

  const chamadosFiltrados = chamadosVisiveisPerfil.filter((c) => {
    const tipoItem = c.tipo || 'reclamacao';
    if (filtroCentral === 'todos') return true;
    return tipoItem === filtroCentral;
  });

  const aplicarFiltroKanban = (lista: ChamadoBot[]) =>
    lista.filter((c) => {
      if (filtroStatusKanban === 'pendentes') return c.status !== 'resolvido';
      if (filtroStatusKanban === 'resolvidos') return c.status === 'resolvido';
      if (filtroStatusKanban === 'com_anexo') return Boolean(c.evidenciaUrl || c.evidenciaNome);
      return true;
    });

  const chamadosFalarSindico = aplicarFiltroKanban(
    chamadosVisiveisPerfil.filter((c) => c.tipo === 'falar_sindico' || c.categoria === 'Atendimento Direto c/ Síndico')
  );
  const chamadosReclamacoes = aplicarFiltroKanban(
    chamadosVisiveisPerfil.filter(
      (c) =>
        (c.tipo || 'reclamacao') === 'reclamacao' &&
        c.categoria !== 'Feedback/Sugestão' &&
        c.categoria !== 'Atendimento Direto c/ Síndico'
    )
  );
  const chamadosFeedbacks = aplicarFiltroKanban(
    chamadosVisiveisPerfil.filter((c) => c.tipo === 'feedback' || c.categoria === 'Feedback/Sugestão')
  );

  const totalReclamacoes = chamadosVisiveisPerfil.filter((c) => (c.tipo || 'reclamacao') === 'reclamacao').length;
  const totalFeedbacks = chamadosVisiveisPerfil.filter((c) => c.tipo === 'feedback').length;
  const totalFalarSindico = chamadosVisiveisPerfil.filter((c) => c.tipo === 'falar_sindico').length;
  const totalComAnexo = chamadosVisiveisPerfil.filter((c) => Boolean(c.evidenciaUrl || c.evidenciaNome)).length;

  // Cálculo da trava de tokens do condomínio ativo
  const statusTokensAtivo = useMemo(() => {
    const condoIdAlvo = currentUser.condominioId || botConfig.condominioId || condominios[0]?.id || '';
    const reg = controlesTokens.find((r) => r.condominioId === condoIdAlvo || r.id === `CTRL-${condoIdAlvo}`);
    const condoObj = condominios.find((c) => c.id === condoIdAlvo);
    const tokensContratados = Number(reg?.tokensComprados ?? condoObj?.tokensContratados ?? 0);
    const franquiaMsgs = tokensContratados * 100;
    const msgsUsadas =
      (Number(reg?.mensagensApiDisparadas) || 0) + (Number(reg?.mensagensEnviadasManual) || 0);
    const saldoMsgs = Math.max(0, franquiaMsgs - msgsUsadas);
    const travaManual = Boolean(reg?.wppBloqueado);
    const travaAutoAtiva = reg?.travarAoZerarTokens !== false;
    const esgotado =
      travaAutoAtiva &&
      ((franquiaMsgs > 0 && msgsUsadas >= franquiaMsgs) || (Boolean(reg?.wppAtivo) && franquiaMsgs === 0));

    return {
      tokensContratados,
      franquiaMsgs,
      msgsUsadas,
      saldoMsgs,
      travaManual,
      esgotado,
      bloqueado: travaManual || esgotado
    };
  }, [controlesTokens, currentUser.condominioId, botConfig.condominioId, condominios]);

  const isImagemUrl = (url?: string, nome?: string) => {
    const alvo = `${url || ''} ${nome || ''}`.toLowerCase();
    return /\.(png|jpe?g|webp|gif|bmp)(\?|$|\s)/.test(alvo) || alvo.startsWith('data:image/');
  };

  const renderKanbanCard = (c: ChamadoBot) => {
    const isFeedback = c.tipo === 'feedback' || c.categoria === 'Feedback/Sugestão';
    const isFalarSindico = c.tipo === 'falar_sindico' || c.categoria === 'Atendimento Direto c/ Síndico';
    const possuiAnexo = Boolean(c.evidenciaUrl || c.evidenciaNome);

    return (
      <div
        key={c.id}
        className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs hover:shadow-md transition-all space-y-2.5"
      >
        {/* Topo: Protocolo, Data e Status */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[10px] font-mono font-black text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
              {c.id}
            </span>
            <span className="text-[10px] text-slate-400 font-mono truncate">{c.criadoEm}</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                c.status === 'aguardando_sindico'
                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                  : c.status === 'resolvido'
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                  : 'bg-blue-100 text-blue-800 border-blue-200'
              }`}
            >
              {c.status === 'aguardando_sindico'
                ? 'Aguardando'
                : c.status === 'resolvido'
                ? 'Resolvido'
                : 'Notificado'}
            </span>
            {isSindicoOrAdm && (
              <button
                type="button"
                onClick={() => removerChamado(c.id)}
                className="text-slate-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 cursor-pointer"
                title="Excluir registro"
                aria-label="Excluir registro"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Quem enviou */}
        <div className="bg-[#f4f7f2] rounded-xl p-2.5 border border-slate-200/80 space-y-1">
          <div className="flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-[#2d5a32] shrink-0" />
            <span className="text-xs font-bold text-[#1c3220] truncate">
              {c.reclamanteNome || 'Morador'}
            </span>
          </div>
          <p className="text-[11px] text-slate-600 font-medium pl-5">
            {c.reclamanteUnidade || 'Unidade não identificada'}
            {c.reclamanteWhatsapp ? ` • ${c.reclamanteWhatsapp}` : ''}
          </p>

          {/* Destino (somente para Reclamações) */}
          {!isFeedback && !isFalarSindico && (
            <div className="pt-1.5 mt-1.5 border-t border-slate-200/80 flex items-center gap-1.5 text-[11px] text-amber-900 font-semibold">
              <Building2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span className="truncate">
                Destino:{' '}
                {c.blocoDestino || c.numeroDestino
                  ? `Bloco ${c.blocoDestino || '-'} • Unid. ${c.numeroDestino || '-'}`
                  : c.unidadeAcusada}
                {c.moradorAcusadoNome ? ` (${c.moradorAcusadoNome})` : ''}
              </span>
            </div>
          )}
        </div>

        {/* Mensagem */}
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
          <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
            {c.relato}
          </p>
        </div>

        {/* Indicador de Anexo */}
        <div className="space-y-2">
          {possuiAnexo ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-900 min-w-0">
                  <Paperclip className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span className="truncate">Possui anexo: {c.evidenciaNome || 'Evidência anexada'}</span>
                </span>
                {c.evidenciaUrl && (
                  <a
                    href={c.evidenciaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 text-[10px] bg-[#2d5a32] hover:bg-[#1c3220] text-white px-2.5 py-1 rounded-lg font-bold transition"
                  >
                    Conferir Anexo
                  </a>
                )}
              </div>
              {c.evidenciaUrl && isImagemUrl(c.evidenciaUrl, c.evidenciaNome) && (
                <a href={c.evidenciaUrl} target="_blank" rel="noopener noreferrer" className="block">
                  <img
                    src={c.evidenciaUrl}
                    alt={c.evidenciaNome || 'Evidência anexada'}
                    className="w-full max-h-36 object-cover rounded-lg border border-emerald-200 hover:opacity-90 transition"
                  />
                </a>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-semibold px-1">
              <Paperclip className="w-3 h-3" />
              <span>Sem anexo</span>
            </div>
          )}
        </div>

        {/* Ações rápidas */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
          {!isFeedback && !isFalarSindico && (
            <a
              href={gerarMensagemAmigavelWhatsApp(c)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => marcarNotificadoWpp(c.id)}
              className="text-[10px] bg-[#2d5a32] hover:bg-[#1f4223] text-white font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1 transition"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Avisar Destino</span>
            </a>
          )}

          {c.reclamanteWhatsapp && (
            <a
              href={gerarLinkRespostaAoMorador(c)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] bg-[#1c3220] hover:bg-[#2d5a32] text-emerald-200 font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1 transition"
            >
              <MessageCircle className="w-3 h-3" />
              <span>Responder Wpp</span>
            </a>
          )}

          {c.status !== 'resolvido' && (
            <button
              type="button"
              onClick={() => marcarComoResolvido(c.id)}
              className="text-[10px] bg-slate-100 hover:bg-emerald-700 text-slate-700 hover:text-white font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition border border-slate-200 ml-auto"
            >
              <CheckCircle className="w-3 h-3" />
              <span>Resolver</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="p-6 bg-white text-slate-900 rounded-2xl shadow-xs border border-slate-200 space-y-6">
      {/* CABEÇALHO DO MÓDULO */}
      <div className="border-b border-slate-100 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="bg-[#2d5a32] p-2.5 rounded-xl text-white shadow-xs">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#1c3220]">
              Chatbot do Síndico
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border ${
              statusTokensAtivo.bloqueado
                ? 'bg-rose-100 text-rose-800 border-rose-300'
                : 'bg-amber-50 text-amber-900 border-amber-300'
            }`}
          >
            <span>
              Tokens: {statusTokensAtivo.tokensContratados} • Saldo: {statusTokensAtivo.saldoMsgs}/{statusTokensAtivo.franquiaMsgs} msgs
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 bg-emerald-50 text-[#2d5a32] border border-emerald-200 px-3 py-1.5 rounded-full text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            WhatsApp Síndico: {botConfig.whatsappSindicoBot}
          </span>
        </div>
      </div>

      {/* AVISO DE BLOQUEIO EM TELA QUANDO OS TOKENS ZERAREM OU A TRAVA ESTIVER ATIVA */}
      {statusTokensAtivo.bloqueado && (
        <div className="bg-rose-50 border-2 border-rose-400 text-rose-950 p-4 sm:p-5 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-rose-600 text-white rounded-xl shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-black uppercase tracking-wider text-rose-900">
                Chatbot & API WhatsApp Bloqueados — Limite de Tokens Atingido
              </h3>
              <p className="text-xs text-rose-800 leading-relaxed">
                {statusTokensAtivo.travaManual
                  ? 'A trava de segurança do WhatsApp foi ativada para este condomínio. Os disparos automáticos estão pausados.'
                  : `Todos os tokens contratados para este mês foram utilizados (${statusTokensAtivo.msgsUsadas} de ${statusTokensAtivo.franquiaMsgs} mensagens). Os envios foram bloqueados automaticamente até a inclusão de novos tokens complementares (1 token = 100 mensagens • R$ 7,50).`}
              </p>
            </div>
          </div>
          <span className="shrink-0 px-3.5 py-2 bg-rose-600 text-white text-xs font-black rounded-xl uppercase tracking-wider text-center">
            🔒 Bloqueado
          </span>
        </div>
      )}

      {/* BLOQUEIO DE INTERAÇÃO PARA O SÍNDICO QUANDO OS TOKENS ACABAREM */}
      {statusTokensAtivo.bloqueado && currentUser.role === 'sindico' ? (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <p className="text-sm font-bold text-slate-800">
            Atendimento do Chatbot temporariamente suspenso por limite de tokens.
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Entre em contato com a administração <strong>VOS Condo</strong> para adicionar tokens complementares ao mês (R$ 7,50 por pacote de 100 mensagens) e liberar o acesso imediatamente.
          </p>
        </div>
      ) : (
      <>

      {/* BARRA DE CONFIGURAÇÃO DA API WHATSAPP + LINK DE ACIONAMENTO (VISÍVEL P/ SÍNDICO E VOS ADM) */}
      {isSindicoOrAdm && (
      <div className="bg-[#f2f5f1] border border-slate-200 p-4 rounded-2xl space-y-3">
        <form
          onSubmit={handleSaveApiConfig}
          className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-3">
            <label className="text-[11px] font-bold text-[#1c3220] flex items-center gap-1.5 mb-1">
              <Phone className="w-3.5 h-3.5 text-[#2d5a32]" />
              <span>WhatsApp do Síndico / Bot *</span>
            </label>
            <input
              type="text"
              required
              placeholder="Ex: 5541999999999"
              value={botConfig.whatsappSindicoBot}
              onChange={(e) => setBotConfig({ ...botConfig, whatsappSindicoBot: e.target.value })}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
            />
          </div>

          <div className="md:col-span-3">
            <label className="text-[11px] font-bold text-slate-700 block mb-1">
              Nome do Assistente no WhatsApp
            </label>
            <input
              type="text"
              placeholder="Ex: Bot da Sindicância VOS"
              value={botConfig.nomeAssistente}
              onChange={(e) => setBotConfig({ ...botConfig, nomeAssistente: e.target.value })}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
            />
          </div>

          <div className="md:col-span-3">
            <label className="text-[11px] font-bold text-slate-700 block mb-1">
              Condomínio Vinculado
            </label>
            <input
              type="text"
              value={botConfig.condominioNome}
              onChange={(e) => setBotConfig({ ...botConfig, condominioNome: e.target.value })}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
            />
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <button
              type="submit"
              className="w-full bg-[#1c3220] hover:bg-[#2d5a32] text-white font-bold py-2 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition shadow-xs min-h-[38px]"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-300" />
              <span>Salvar Configuração</span>
            </button>
          </div>

          {/* Parâmetros Oficiais Meta WhatsApp Cloud API (Webhook Firebase Cloud Functions) */}
          <div className="md:col-span-12 pt-3 mt-1 border-t border-slate-300/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-5">
              <label className="text-[11px] font-bold text-[#1c3220] flex items-center justify-between mb-1">
                <span>URL do Webhook (Meta Cloud API)</span>
                <button
                  type="button"
                  onClick={() => copiarTexto(WEBHOOK_URL_META, 'URL do Webhook Meta copiada!')}
                  className="text-[10px] text-[#2d5a32] hover:underline font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> Copiar URL
                </button>
              </label>
              <input
                type="text"
                readOnly
                value={WEBHOOK_URL_META}
                className="w-full bg-slate-100 border border-slate-300 rounded-xl px-3 py-2 text-[11px] font-mono text-slate-700 select-all cursor-text"
              />
            </div>

            <div className="lg:col-span-3">
              <label className="text-[11px] font-bold text-slate-700 block mb-1">
                Phone Number ID (Meta)
              </label>
              <input
                type="text"
                placeholder="Ex: 109283746512345"
                value={botConfig.metaPhoneNumberId || ''}
                onChange={(e) => setBotConfig({ ...botConfig, metaPhoneNumberId: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="text-[11px] font-bold text-slate-700 block mb-1">
                Template Aviso (Meta)
              </label>
              <input
                type="text"
                placeholder="aviso_reclamacao_condominio"
                value={botConfig.metaTemplateReclamacao || 'aviso_reclamacao_condominio'}
                onChange={(e) => setBotConfig({ ...botConfig, metaTemplateReclamacao: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="flex items-center gap-2 bg-white border border-slate-300 rounded-xl px-3 py-2 text-[11px] font-bold text-[#1c3220] cursor-pointer min-h-[38px]">
                <input
                  type="checkbox"
                  checked={botConfig.autoDisparoWpp !== false}
                  onChange={(e) => setBotConfig({ ...botConfig, autoDisparoWpp: e.target.checked })}
                  className="accent-[#2d5a32] rounded cursor-pointer"
                />
                <span className="leading-tight">Auto-notificar reclamado</span>
              </label>
            </div>
          </div>
        </form>

        {/* Barra de Compartilhamento Rápido para os Moradores acionarem o Bot de graça */}
        <div className="pt-3 border-t border-slate-300/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-700">
            <Link2 className="w-4 h-4 text-[#2d5a32] shrink-0" />
            <span>
              <strong>Acionamento pelos Moradores:</strong> Envie o link do Chatbot no grupo do WhatsApp do condomínio ou na mensagem de saudação automática do WhatsApp.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => copiarTexto(linkPortalBotMorador, 'Link direto do Chatbot copiado!')}
              className="px-3 py-1.5 bg-white hover:bg-emerald-50 text-[#1c3220] border border-slate-300 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
            >
              <Copy className="w-3.5 h-3.5 text-[#2d5a32]" />
              <span>Copiar Link do Chatbot</span>
            </button>
            <button
              type="button"
              onClick={() => copiarTexto(textoConviteGrupoWpp, 'Convite com as 3 opções copiado para colar no WhatsApp!')}
              className="px-3 py-1.5 bg-[#2d5a32] hover:bg-[#1f4223] text-white rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition shadow-2xs"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Copiar Convite p/ Grupo do WhatsApp</span>
            </button>
          </div>
        </div>

        {(configSavedNotice || copiedLinkNotice) && (
          <div className="bg-emerald-800 text-emerald-100 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-300" />
            <span>
              {copiedLinkNotice ||
                `Número de WhatsApp (${botConfig.whatsappSindicoBot}) vinculado com sucesso à API do Chatbot do Síndico!`}
            </span>
          </div>
        )}
      </div>
      )}

      {/* ========================================================================= */}
      {/* QUADRO KANBAN EM TEMPO REAL — CAMINHOS SELECIONADOS NO WHATSAPP           */}
      {/* ========================================================================= */}
      <div className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-black text-[#1c3220] flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#2d5a32]" />
              <span>Kanban de Atendimentos do WhatsApp ({chamadosVisiveisPerfil.length})</span>
            </h3>
            <p className="text-[11px] text-slate-500">
              Cada caminho escolhido pelo morador no WhatsApp cai automaticamente na coluna correspondente com remetente, mensagem e anexo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Filtro de Status / Anexos do Kanban */}
            <div className="flex flex-wrap items-center gap-1 bg-[#f2f5f1] p-1 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setFiltroStatusKanban('todos')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                  filtroStatusKanban === 'todos' ? 'bg-[#1c3220] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todos ({chamadosVisiveisPerfil.length})
              </button>
              <button
                type="button"
                onClick={() => setFiltroStatusKanban('pendentes')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                  filtroStatusKanban === 'pendentes' ? 'bg-amber-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pendentes
              </button>
              <button
                type="button"
                onClick={() => setFiltroStatusKanban('com_anexo')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition flex items-center gap-1 ${
                  filtroStatusKanban === 'com_anexo' ? 'bg-[#2d5a32] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Paperclip className="w-3 h-3" />
                <span>Com Anexo ({totalComAnexo})</span>
              </button>
              <button
                type="button"
                onClick={() => setFiltroStatusKanban('resolvidos')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                  filtroStatusKanban === 'resolvidos' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Resolvidos
              </button>
            </div>

            <button
              type="button"
              onClick={() => setMostrarSimulador((prev) => !prev)}
              className="px-3 py-1.5 bg-[#f2f5f1] hover:bg-[#e2ebe0] text-[#1c3220] border border-slate-300 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
            >
              <Bot className="w-3.5 h-3.5 text-[#2d5a32]" />
              <span>{mostrarSimulador ? 'Ocultar Registro Manual / Simulador' : 'Simular / Registrar Manualmente'}</span>
            </button>
          </div>
        </div>

        {/* 3 COLUNAS DO KANBAN: FALAR COM O SÍNDICO | RECLAMAÇÕES | FEEDBACKS */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {/* COLUNA 1: FALAR COM O SÍNDICO */}
          <div className="bg-[#f4f7f2] rounded-2xl border border-slate-200 overflow-hidden flex flex-col">
            <div className="bg-[#1c3220] text-white px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Headset className="w-4 h-4 text-emerald-300" />
                <h4 className="text-xs font-bold uppercase tracking-wider">Falar com o Síndico</h4>
              </div>
              <span className="bg-emerald-800 text-emerald-100 text-[11px] font-black px-2.5 py-0.5 rounded-full">
                {chamadosFalarSindico.length}
              </span>
            </div>
            <div className="p-3 space-y-3 max-h-[620px] overflow-y-auto">
              {chamadosFalarSindico.length === 0 ? (
                <div className="p-6 text-center text-[11px] text-slate-400 border border-dashed border-slate-300 rounded-xl bg-white/60">
                  Nenhuma solicitação direta ao Síndico neste filtro.
                </div>
              ) : (
                chamadosFalarSindico.map(renderKanbanCard)
              )}
            </div>
          </div>

          {/* COLUNA 2: RECLAMAÇÕES */}
          <div className="bg-amber-50/50 rounded-2xl border border-amber-200/80 overflow-hidden flex flex-col">
            <div className="bg-amber-600 text-white px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-100" />
                <h4 className="text-xs font-bold uppercase tracking-wider">Reclamações</h4>
              </div>
              <span className="bg-amber-800/80 text-white text-[11px] font-black px-2.5 py-0.5 rounded-full">
                {chamadosReclamacoes.length}
              </span>
            </div>
            <div className="p-3 space-y-3 max-h-[620px] overflow-y-auto">
              {chamadosReclamacoes.length === 0 ? (
                <div className="p-6 text-center text-[11px] text-slate-400 border border-dashed border-amber-300/80 rounded-xl bg-white/70">
                  Nenhuma reclamação registrada neste filtro.
                </div>
              ) : (
                chamadosReclamacoes.map(renderKanbanCard)
              )}
            </div>
          </div>

          {/* COLUNA 3: FEEDBACKS */}
          <div className="bg-emerald-50/40 rounded-2xl border border-emerald-200/80 overflow-hidden flex flex-col">
            <div className="bg-[#2d5a32] text-white px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-200" />
                <h4 className="text-xs font-bold uppercase tracking-wider">Feedbacks</h4>
              </div>
              <span className="bg-emerald-900/80 text-emerald-100 text-[11px] font-black px-2.5 py-0.5 rounded-full">
                {chamadosFeedbacks.length}
              </span>
            </div>
            <div className="p-3 space-y-3 max-h-[620px] overflow-y-auto">
              {chamadosFeedbacks.length === 0 ? (
                <div className="p-6 text-center text-[11px] text-slate-400 border border-dashed border-emerald-300/80 rounded-xl bg-white/70">
                  Nenhum feedback recebido neste filtro.
                </div>
              ) : (
                chamadosFeedbacks.map(renderKanbanCard)
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ÁREA OPCIONAL: SIMULADOR / REGISTRO MANUAL + HISTÓRICO EM LISTA */}
      {mostrarSimulador && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pt-4 border-t border-slate-200">
        {/* ========================================================================= */}
        {/* COLUNA ESQUERDA (5 cols): CHATBOT INTERATIVO (3 OPÇÕES INICIAIS)          */}
        {/* ========================================================================= */}
        <div className="lg:col-span-5 bg-[#f8faf6] border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          {/* Topo Estilo WhatsApp do Bot */}
          <div className="bg-[#1c3220] text-white p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#2d5a32] flex items-center justify-center border border-emerald-400/40">
                <Bot className="w-5 h-5 text-emerald-200" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <span>{botConfig.nomeAssistente}</span>
                  <span className="text-[9px] bg-emerald-600 text-white px-1.5 py-0.5 rounded-full">Online</span>
                </h3>
                <p className="text-[11px] text-emerald-200/80 font-mono">
                  WhatsApp: {botConfig.whatsappSindicoBot}
                </p>
              </div>
            </div>
            {modoChat !== 'menu' && (
              <button
                type="button"
                onClick={() => {
                  setModoChat('menu');
                  setPassoReclamacao(1);
                }}
                className="text-[11px] bg-[#2d5a32] hover:bg-emerald-700 text-white px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer transition"
              >
                <RotateCcw className="w-3 h-3" /> Menu Inicial
              </button>
            )}
          </div>

          <div className="p-4 space-y-4">
            {/* Identificação do Remetente (Morador que está usando o Chat) */}
            <div className="bg-white p-2.5 rounded-xl border border-slate-200 space-y-1.5 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-[10px] font-bold text-[#2d5a32] uppercase tracking-wider shrink-0">
                  Identificação do Remetente (Morador)
                </span>
                {currentUser.role === 'vos_adm' && todosMoradoresImportados.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const m = todosMoradoresImportados.find((item) => item.id === e.target.value);
                      if (m) {
                        setRemetenteNome(m.nomeMorador);
                        const blocoPrefix = m.bloco && m.bloco !== 'Único' ? `${m.bloco} - ` : '';
                        setRemetenteUnidade(`${blocoPrefix}Unid. ${m.unidade} (${m.especificidade})`);
                        setRemetenteWhatsapp(m.whatsapp || m.telefone || '');
                      }
                    }}
                    className="w-full sm:w-auto max-w-full sm:max-w-[190px] truncate bg-[#e8f0e6] border border-[#2d5a32]/30 rounded-lg px-2 py-1 text-[10px] font-bold text-[#1c3220] cursor-pointer outline-hidden"
                  >
                    <option value="">Selecionar unidade ({todosMoradoresImportados.length})</option>
                    {todosMoradoresImportados.map((m) => (
                      <option key={m.id} value={m.id}>
                        Unid. {m.unidade} ({m.especificidade}) — {m.nomeMorador}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                <div className="min-w-0">
                  <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Seu Nome *</label>
                  <input
                    type="text"
                    value={remetenteNome}
                    readOnly
                    disabled
                    title="Dado pré-preenchido automaticamente do banco de dados do condomínio"
                    className="w-full bg-slate-200/80 border border-slate-300 rounded-lg px-2 py-1 text-[11px] text-slate-700 font-bold cursor-not-allowed select-none truncate"
                  />
                </div>
                <div className="min-w-0">
                  <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Unidade / Bloco *</label>
                  <input
                    type="text"
                    value={remetenteUnidade}
                    readOnly
                    disabled
                    title="Dado pré-preenchido automaticamente do banco de dados do condomínio"
                    className="w-full bg-slate-200/80 border border-slate-300 rounded-lg px-2 py-1 text-[11px] text-slate-700 font-semibold cursor-not-allowed select-none truncate"
                  />
                </div>
                <div className="min-w-0">
                  <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Seu WhatsApp</label>
                  <input
                    type="text"
                    value={remetenteWhatsapp}
                    onChange={(e) => setRemetenteWhatsapp(e.target.value)}
                    placeholder="554199..."
                    className="w-full bg-[#f8faf6] border border-slate-300 rounded-lg px-2 py-1 text-[11px] font-mono text-slate-900 outline-hidden focus:ring-1 focus:ring-[#2d5a32]"
                  />
                </div>
              </div>
            </div>

            {/* ===================================================================== */}
            {/* MENU INICIAL DO CHATBOT: 3 OPÇÕES (1- FEEDBACK, 2- RECLAMAÇÃO, 3- SÍNDICO) */}
            {/* ===================================================================== */}
            {modoChat === 'menu' && (
              <div className="space-y-3">
                <div className="bg-emerald-50/90 border border-emerald-200 p-3.5 rounded-2xl rounded-tl-xs text-xs text-slate-800 space-y-1">
                  <p className="font-bold text-[#1c3220]">
                    👋 Olá, tudo bem?
                  </p>
                  <p className="text-slate-600 text-xs font-medium">
                    Em que posso ajudar?
                  </p>
                </div>

                <div className="space-y-2.5 pt-1">
                  {/* OPÇÃO 1: FEEDBACK */}
                  <button
                    type="button"
                    onClick={() => setModoChat('feedback')}
                    className="w-full p-3.5 rounded-2xl bg-white hover:bg-[#f2f5f1] border-2 border-slate-200 hover:border-[#2d5a32] text-left transition-all shadow-2xs hover:shadow-md cursor-pointer group flex items-center gap-3.5"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#e8f0e6] text-[#2d5a32] flex items-center justify-center group-hover:bg-[#2d5a32] group-hover:text-white transition-colors shrink-0 font-black text-sm">
                      1
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-bold text-sm text-[#1c3220] flex items-center gap-1.5">
                        <MessageSquare className="w-4 h-4 text-[#2d5a32]" />
                        <span>Feedback</span>
                      </h4>
                      <p className="text-[11px] text-slate-500 leading-snug">
                        Perfeito, sinta-se à vontade para me contar sua ideia / feedback.
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#2d5a32] shrink-0" />
                  </button>

                  {/* OPÇÃO 2: RECLAMAÇÃO */}
                  <button
                    type="button"
                    onClick={() => {
                      setModoChat('reclamacao');
                      setPassoReclamacao(1);
                    }}
                    className="w-full p-3.5 rounded-2xl bg-white hover:bg-[#f2f5f1] border-2 border-slate-200 hover:border-[#2d5a32] text-left transition-all shadow-2xs hover:shadow-md cursor-pointer group flex items-center gap-3.5"
                  >
                    <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center group-hover:bg-[#1c3220] group-hover:text-amber-300 transition-colors shrink-0 font-black text-sm">
                      2
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-bold text-sm text-[#1c3220] flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                        <span>Reclamação</span>
                      </h4>
                      <p className="text-[11px] text-slate-500 leading-snug">
                        Informe o apartamento/bloco, anexe evidência para análise e mantenha sigilo total.
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#2d5a32] shrink-0" />
                  </button>

                  {/* OPÇÃO 3: FALAR COMIGO */}
                  <button
                    type="button"
                    onClick={() => setModoChat('falar_sindico')}
                    className="w-full p-3.5 rounded-2xl bg-white hover:bg-[#f2f5f1] border-2 border-slate-200 hover:border-[#2d5a32] text-left transition-all shadow-2xs hover:shadow-md cursor-pointer group flex items-center gap-3.5"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#1c3220] text-emerald-300 flex items-center justify-center group-hover:bg-[#2d5a32] group-hover:text-white transition-colors shrink-0 font-black text-sm">
                      3
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-bold text-sm text-[#1c3220] flex items-center gap-1.5">
                        <Headset className="w-4 h-4 text-[#2d5a32]" />
                        <span>Falar comigo</span>
                      </h4>
                      <p className="text-[11px] text-slate-500 leading-snug">
                        Registra o protocolo no painel e transfere o atendimento direto para o Síndico.
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#2d5a32] shrink-0" />
                  </button>
                </div>
              </div>
            )}

            {/* ===================================================================== */}
            {/* OPÇÃO 1: FLUXO DE FEEDBACK                                            */}
            {/* ===================================================================== */}
            {modoChat === 'feedback' && (
              <form onSubmit={handleEnviarFeedback} className="space-y-3 bg-white p-4 rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-xs font-bold text-[#1c3220] flex items-center gap-1.5">
                    <MessageSquare className="w-4 h-4 text-[#2d5a32]" />
                    <span>Opção 1 — Feedback</span>
                  </span>
                  <span className="text-[10px] bg-[#e8f0e6] text-[#2d5a32] font-bold px-2 py-0.5 rounded-full">
                    Vai para a Central
                  </span>
                </div>

                <div className="bg-emerald-50/70 border border-emerald-200 p-3 rounded-xl text-xs text-slate-800 font-medium">
                  Perfeito, sinta-se à vontade para me contar sua ideia / feedback.
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Seu Feedback *</label>
                  <textarea
                    required
                    rows={4}
                    placeholder="Digite aqui seu feedback, sugestão de melhoria ou comentário..."
                    value={feedbackTexto}
                    onChange={(e) => setFeedbackTexto(e.target.value)}
                    className="w-full bg-[#f8faf6] border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
                  />
                </div>

                {feedbackEnviadoSucesso ? (
                  <div className="bg-emerald-800 text-white p-3 rounded-xl text-xs font-bold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                    <span>Feedback registrado com sucesso no módulo do Síndico!</span>
                  </div>
                ) : (
                  <button
                    type="submit"
                    className="w-full bg-[#2d5a32] hover:bg-[#1f4223] text-white font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer transition shadow-xs"
                  >
                    <Send className="w-4 h-4" /> Enviar Feedback
                  </button>
                )}
              </form>
            )}

            {/* ===================================================================== */}
            {/* OPÇÃO 2: FLUXO DE RECLAMAÇÕES DIVIDIDO EM 4 PASSOS                    */}
            {/* ===================================================================== */}
            {modoChat === 'reclamacao' && (
              <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-4">
                {/* Barra de Progresso dos 4 Passos */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#1c3220]">
                    <span>Opção 2 — Reclamação em 4 Passos</span>
                    <span className="bg-[#e8f0e6] text-[#2d5a32] px-2 py-0.5 rounded-full">
                      Passo {passoReclamacao} de 4
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {[
                      { num: 1, label: '1. Mensagem' },
                      { num: 2, label: '2. Destino' },
                      { num: 3, label: '3. Evidência' },
                      { num: 4, label: '4. Aviso Wpp' }
                    ].map((p) => (
                      <button
                        key={p.num}
                        type="button"
                        onClick={() => setPassoReclamacao(p.num as 1 | 2 | 3 | 4)}
                        className={`py-2 sm:py-1.5 px-2 sm:px-1 rounded-lg text-[11px] sm:text-[10px] font-bold text-center transition cursor-pointer border ${
                          passoReclamacao === p.num
                            ? 'bg-[#2d5a32] text-white border-[#1c3220] shadow-xs'
                            : passoReclamacao > p.num
                            ? 'bg-emerald-100 text-[#2d5a32] border-emerald-300'
                            : 'bg-slate-100 text-slate-400 border-slate-200'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* PASSO 1: O MORADOR ESCREVE A MENSAGEM */}
                {passoReclamacao === 1 && (
                  <div className="space-y-3">
                    <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-[11px] text-amber-900">
                      <strong>Passo 1:</strong> Pode me dizer o apartamento e bloco que você gostaria de registrar a reclamação? Por gentileza anexe evidência para análise (foto, vídeo, prints...).
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">Categoria da Reclamação *</label>
                      <select
                        value={categoria}
                        onChange={(e) => setCategoria(e.target.value as ChamadoBot['categoria'])}
                        className="w-full bg-[#f8faf6] border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-semibold focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
                      >
                        <option value="Barulho/Silêncio">Barulho / Lei do Silêncio</option>
                        <option value="Estacionamento">Estacionamento / Vaga de Garagem</option>
                        <option value="Obras fora de horário">Obras fora de horário</option>
                        <option value="Animais/Pets">Animais / Pets nas Áreas Comuns</option>
                        <option value="Outros">Outros</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">
                        Mensagem da Reclamação (enviar evidência abaixo para análise) *
                      </label>
                      <textarea
                        rows={3}
                        placeholder="Descreva o ocorrido com detalhes (no Passo 3 você anexará a evidência para análise)..."
                        value={relatoReclamacao}
                        onChange={(e) => setRelatoReclamacao(e.target.value)}
                        className="w-full bg-[#f8faf6] border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={!relatoReclamacao.trim()}
                      onClick={() => setPassoReclamacao(2)}
                      className="w-full bg-[#2d5a32] disabled:bg-slate-300 hover:bg-[#1f4223] text-white font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer transition"
                    >
                      <span>Passo 2: Destinar a Alguém (Número e Bloco)</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* PASSO 2: DESTINA A ALGUÉM (INFORMA O NÚMERO E BLOCO DO DESTINO) */}
                {passoReclamacao === 2 && (
                  <div className="space-y-3">
                    <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-[11px] text-amber-900">
                      <strong>Passo 2:</strong> Informe o <strong>Bloco</strong> e o <strong>Número da Unidade</strong> de destino da reclamação (se a planilha Excel do condomínio estiver anexada, os dados de WhatsApp são puxados automaticamente).
                    </div>

                    {isSindicoOrAdm && todosMoradoresImportados.length > 0 && (
                      <div>
                        <label className="text-[11px] font-bold text-[#2d5a32] block mb-1">
                          Selecionar Unidade da Planilha do Condomínio ({todosMoradoresImportados.length} unidades):
                        </label>
                        <select
                          onChange={(e) => {
                            const mor = todosMoradoresImportados.find((m) => m.id === e.target.value);
                            if (mor) {
                              setBlocoDestino(mor.bloco);
                              setNumeroDestino(mor.unidade);
                              setMoradorAcusadoNome(mor.nomeMorador);
                              setMoradorAcusadoWhatsapp(mor.whatsapp);
                            }
                          }}
                          defaultValue=""
                          className="w-full bg-[#e8f0e6] border border-[#2d5a32]/30 rounded-xl px-3 py-2 text-xs font-bold text-[#1c3220] outline-hidden"
                        >
                          <option value="">-- Escolher unidade cadastrada na planilha (Opcional) --</option>
                          {todosMoradoresImportados.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.bloco} - Unid. {m.unidade} ({m.nomeMorador}) {m.vagaGaragem ? `• Vaga ${m.vagaGaragem}` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1">Bloco de Destino *</label>
                        <input
                          type="text"
                          placeholder="Ex: Bloco A / Único"
                          value={blocoDestino}
                          onChange={(e) => setBlocoDestino(e.target.value)}
                          className="w-full bg-[#f8faf6] border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-[#2d5a32] outline-hidden font-semibold"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1">Número / Apto *</label>
                        <input
                          type="text"
                          placeholder="Ex: 101 / 302"
                          value={numeroDestino}
                          onChange={(e) => setNumeroDestino(e.target.value)}
                          className="w-full bg-[#f8faf6] border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-[#2d5a32] outline-hidden font-semibold"
                        />
                      </div>
                    </div>

                    {isSindicoOrAdm ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="text-xs font-bold text-slate-700 block mb-1">Nome do Destinatário</label>
                          <input
                            type="text"
                            placeholder="Ex: João Silva (Opcional)"
                            value={moradorAcusadoNome}
                            onChange={(e) => setMoradorAcusadoNome(e.target.value)}
                            className="w-full bg-[#f8faf6] border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-700 block mb-1">WhatsApp do Destinatário</label>
                          <input
                            type="text"
                            placeholder="5541999999999"
                            value={moradorAcusadoWhatsapp}
                            onChange={(e) => setMoradorAcusadoWhatsapp(e.target.value)}
                            className="w-full bg-[#f8faf6] border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-mono focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
                          />
                        </div>
                      </div>
                    ) : (
                      moradorAcusadoNome && (
                        <div className="bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl text-[11px] text-emerald-900 flex items-center gap-2 font-semibold">
                          <CheckCircle2 className="w-4 h-4 text-[#2d5a32] shrink-0" />
                          <span>
                            Unidade localizada na base do condomínio. Os dados de contato do morador estão vinculados com sigilo (LGPD) para mediação da Sindicância.
                          </span>
                        </div>
                      )
                    )}

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPassoReclamacao(1)}
                        className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        Voltar
                      </button>
                      <button
                        type="button"
                        disabled={!numeroDestino.trim()}
                        onClick={() => setPassoReclamacao(3)}
                        className="flex-1 bg-[#2d5a32] disabled:bg-slate-300 hover:bg-[#1f4223] text-white font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer transition"
                      >
                        <span>Passo 3: Enviar a Evidência</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* PASSO 3: ENVIA A EVIDÊNCIA */}
                {passoReclamacao === 3 && (
                  <div className="space-y-3">
                    <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-[11px] text-amber-900">
                      <strong>Passo 3:</strong> Envie a evidência (foto, print, áudio ou descrição da prova) para análise da reclamação.
                    </div>

                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-emerald-700/30 hover:border-[#2d5a32] bg-[#f8faf6] p-4 rounded-xl text-center cursor-pointer transition space-y-1.5"
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*,video/*,audio/*,.pdf"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                      <Paperclip className="w-6 h-6 text-[#2d5a32] mx-auto" />
                      <p className="text-xs font-bold text-[#1c3220]">
                        {uploadingEvidencia
                          ? 'Enviando evidência para a nuvem...'
                          : evidenciaNome
                          ? `Evidência anexada: ${evidenciaNome}`
                          : 'Clique para anexar Foto, Áudio, Vídeo ou PDF'}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        Ou descreva abaixo o link/detalhe da evidência para análise
                      </p>
                    </div>

                    {evidenciaUrl && (
                      <div className="rounded-xl overflow-hidden border border-slate-200 max-h-32 bg-slate-100 flex items-center justify-center">
                        <img src={evidenciaUrl} alt="Evidência" className="max-h-32 object-contain" />
                      </div>
                    )}

                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">
                        Descrição / Identificação da Evidência *
                      </label>
                      <input
                        type="text"
                        placeholder="Ex: Foto do veículo na vaga G1-12 às 22h30 / Áudio de barulho"
                        value={evidenciaNome}
                        onChange={(e) => setEvidenciaNome(e.target.value)}
                        className="w-full bg-[#f8faf6] border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
                      />
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPassoReclamacao(2)}
                        className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        Voltar
                      </button>
                      <button
                        type="button"
                        onClick={() => setPassoReclamacao(4)}
                        className="flex-1 bg-[#2d5a32] hover:bg-[#1f4223] text-white font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer transition"
                      >
                        <span>Passo 4: Aviso Amigável no WhatsApp</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* PASSO 4: O BOT INFORMA NO WPP O RESPONSÁVEL DE FORMA AMIGÁVEL */}
                {passoReclamacao === 4 && (
                  <div className="space-y-3">
                    <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl text-[11px] text-emerald-950 space-y-1">
                      <p className="font-bold flex items-center gap-1.5 text-[#1c3220]">
                        <Sparkles className="w-4 h-4 text-[#2d5a32]" />
                        <span>Passo 4: Bot Informa o Responsável no WhatsApp de Forma Amigável</span>
                      </p>
                      <p className="text-slate-600">
                        O Bot informa ao morador destinatário sobre a reclamação, avisa que a evidência passará por análise e alerta de forma amigável sobre as consequências previstas no Regimento Interno.
                      </p>
                    </div>

                    {/* Prévia da Mensagem Amigável do Bot */}
                    <div className="bg-[#f2f5f1] border border-slate-300 p-3 rounded-xl text-[11px] space-y-1.5 font-sans text-slate-800">
                      <div className="flex items-center justify-between text-[10px] font-bold text-[#2d5a32] border-b border-slate-200 pb-1">
                        <span>PRÉVIA DA MENSAGEM AMIGÁVEL NO WHATSAPP</span>
                        <span>Destino: Bloco {blocoDestino || 'Único'} - Unid. {numeroDestino}</span>
                      </div>
                      <p>
                        🤖 <strong>{botConfig.nomeAssistente}</strong>: Olá,{' '}
                        <strong>
                          {isSindicoOrAdm
                            ? moradorAcusadoNome || `Morador(a) da Unid. ${numeroDestino}`
                            : `Responsável da Unid. ${numeroDestino}`}
                        </strong>
                        !
                      </p>
                      <p>
                        Recebemos um apontamento sobre <strong>{categoria}</strong>: <em>"{relatoReclamacao}"</em>
                      </p>
                      <p className="text-amber-900 bg-amber-50/80 px-2 py-1 rounded border border-amber-200">
                        📎 <strong>Evidência em análise:</strong> {evidenciaNome || 'Anexada pelo morador'}. Informamos que a reclamação será analisada pela sindicância e alertamos de forma amigável que a reincidência pode gerar advertências ou sanções do Regimento Interno.
                      </p>
                    </div>

                    <div className="space-y-2">
                      {isSindicoOrAdm ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleConcluirReclamacao(true)}
                            className="w-full bg-[#2d5a32] hover:bg-[#1f4223] text-white font-bold py-2.5 px-3 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer transition shadow-md"
                          >
                            <Send className="w-4 h-4" />
                            <span>Registrar e Disparar Aviso Amigável no WhatsApp (R$ 0,00)</span>
                          </button>

                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setPassoReclamacao(3)}
                              className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              Voltar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleConcluirReclamacao(false)}
                              className="flex-1 bg-slate-100 hover:bg-slate-200 text-[#1c3220] border border-slate-300 font-bold py-2 px-3 rounded-xl text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition"
                            >
                              <span>Apenas Registrar no Painel (Síndico Dispara Depois)</span>
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setPassoReclamacao(3)}
                            className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            Voltar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConcluirReclamacao(false)}
                            className="flex-1 bg-[#2d5a32] hover:bg-[#1f4223] text-white font-bold py-2.5 px-3 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer transition shadow-md"
                          >
                            <Send className="w-4 h-4" />
                            <span>Enviar Reclamação c/ Sigilo para a Sindicância</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ===================================================================== */}
            {/* OPÇÃO 3: FALAR COM SÍNDICO (ATENDIMENTO DIRETO)                       */}
            {/* ===================================================================== */}
            {modoChat === 'falar_sindico' && (
              <form onSubmit={handleFalarComSindico} className="space-y-3 bg-white p-4 rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-xs font-bold text-[#1c3220] flex items-center gap-1.5">
                    <Headset className="w-4 h-4 text-[#2d5a32]" />
                    <span>Opção 3 — Falar Diretamente com o Síndico</span>
                  </span>
                  <span className="text-[10px] bg-[#1c3220] text-emerald-300 font-bold px-2 py-0.5 rounded-full">
                    WhatsApp Direto
                  </span>
                </div>

                <div className="bg-emerald-50/70 border border-emerald-200 p-3 rounded-xl text-[11px] text-slate-700">
                  Informe o assunto abaixo. O chamado ficará registrado na Central do Síndico e abrirá imediatamente a conversa no WhatsApp oficial do Síndico (<strong>{botConfig.whatsappSindicoBot}</strong>).
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Nível de Prioridade</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['Normal', 'Urgente'] as const).map((niv) => (
                      <button
                        key={niv}
                        type="button"
                        onClick={() => setUrgenciaSindico(niv)}
                        className={`py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          urgenciaSindico === niv
                            ? niv === 'Urgente'
                              ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                              : 'bg-[#2d5a32] text-white border-[#1c3220] shadow-xs'
                            : 'bg-[#f8faf6] text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {niv === 'Urgente' ? '⚡ Urgente' : '📋 Atendimento Normal'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Motivo do Contato / Mensagem ao Síndico *</label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Descreva brevemente o assunto que deseja tratar com o Síndico..."
                    value={assuntoSindico}
                    onChange={(e) => setAssuntoSindico(e.target.value)}
                    className="w-full bg-[#f8faf6] border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full bg-[#1c3220] hover:bg-[#2d5a32] text-white font-bold py-2.5 px-3 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer transition shadow-md"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-300" />
                  <span>Registrar e Abrir Conversa c/ Síndico no WhatsApp</span>
                </button>
              </form>
            )}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* COLUNA DIREITA (7 cols): PAINEL DO SÍNDICO (REMETENTE, DESTINATÁRIO, ETC) */}
        {/* ========================================================================= */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#1c3220]">
                {isSindicoOrAdm
                  ? `Central do Chatbot do Síndico — Histórico Completo (${chamadosFiltrados.length})`
                  : `Meus Protocolos Enviados (${chamadosFiltrados.length})`}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isSindicoOrAdm ? (
                  <>
                    Constam todas as <strong>Reclamações</strong>, <strong>Feedbacks</strong> e <strong>Solicitações ao Síndico</strong> com Remetente e Destinatário
                  </>
                ) : (
                  <>Acompanhe o status das suas manifestações enviadas para a Sindicância</>
                )}
              </p>
            </div>

            {/* Filtros Rápidos das 3 Opções */}
            <div className="flex flex-wrap items-center gap-1 bg-[#f2f5f1] p-1 rounded-xl border border-slate-200 shrink-0">
              <button
                type="button"
                onClick={() => setFiltroCentral('todos')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                  filtroCentral === 'todos' ? 'bg-[#1c3220] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todos ({chamadosVisiveisPerfil.length})
              </button>
              <button
                type="button"
                onClick={() => setFiltroCentral('feedback')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                  filtroCentral === 'feedback' ? 'bg-[#2d5a32] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                1. Feedbacks ({totalFeedbacks})
              </button>
              <button
                type="button"
                onClick={() => setFiltroCentral('reclamacao')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                  filtroCentral === 'reclamacao' ? 'bg-[#2d5a32] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                2. Reclamações ({totalReclamacoes})
              </button>
              <button
                type="button"
                onClick={() => setFiltroCentral('falar_sindico')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                  filtroCentral === 'falar_sindico' ? 'bg-[#2d5a32] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                3. Síndico ({totalFalarSindico})
              </button>
            </div>
          </div>

          {chamadosFiltrados.length === 0 ? (
            <div className="p-8 text-center border border-dashed border-slate-300 rounded-2xl bg-[#f8faf6] text-xs text-slate-500">
              Nenhum registro encontrado neste filtro. Utilize o Chatbot ao lado nas opções <strong>1 - Feedback</strong>, <strong>2 - Reclamação</strong> ou <strong>3 - Falar com Síndico</strong>.
            </div>
          ) : (
            <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
              {chamadosFiltrados.map((c) => {
                const isFeedback = c.tipo === 'feedback' || c.categoria === 'Feedback/Sugestão';
                const isFalarSindico = c.tipo === 'falar_sindico' || c.categoria === 'Atendimento Direto c/ Síndico';

                return (
                  <div
                    key={c.id}
                    className={`p-4 rounded-2xl border shadow-2xs transition-all space-y-3 ${
                      isFeedback
                        ? 'bg-[#f8faf6] border-emerald-200'
                        : isFalarSindico
                        ? 'bg-amber-50/40 border-amber-300'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    {/* Topo do Card: Tipo, Categoria, Data e Status */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                            isFeedback
                              ? 'bg-[#2d5a32] text-white'
                              : isFalarSindico
                              ? 'bg-amber-600 text-white'
                              : 'bg-[#1c3220] text-amber-300'
                          }`}
                        >
                          {isFeedback
                            ? '1️⃣ Feedback'
                            : isFalarSindico
                            ? '3️⃣ Falar com Síndico'
                            : `2️⃣ Reclamação • ${c.categoria}`}
                        </span>
                        <span className="text-[11px] text-slate-400 font-mono font-bold">{c.id}</span>
                        <span className="text-[11px] text-slate-500 font-mono">{c.criadoEm}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold border ${
                            c.status === 'aguardando_sindico'
                              ? 'bg-amber-100 text-amber-900 border-amber-300'
                              : c.status === 'resolvido'
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                              : 'bg-blue-100 text-blue-800 border-blue-200'
                          }`}
                        >
                          {c.status === 'aguardando_sindico'
                            ? '📋 Aguardando Síndico'
                            : c.status === 'resolvido'
                            ? '✅ Analisado / Resolvido'
                            : '🤖 Avisado via WhatsApp (Grátis)'}
                        </span>
                        {isSindicoOrAdm && (
                          <button
                            onClick={() => removerChamado(c.id)}
                            className="text-slate-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 cursor-pointer"
                            title="Excluir registro"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Quadro Remetente -> Destinatário bem claro */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-[#f2f5f1] p-3 rounded-xl border border-slate-200 text-xs">
                      <div className="flex items-start gap-2 min-w-0">
                        <div className="p-1.5 rounded-lg bg-white border border-slate-200 text-[#2d5a32] shrink-0">
                          <User className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                            Remetente (Quem enviou)
                          </span>
                          <p className="font-bold text-slate-900 truncate">
                            {c.reclamanteNome || 'Morador'}
                          </p>
                          <p className="text-[11px] text-[#2d5a32] font-semibold truncate">
                            {c.reclamanteUnidade || 'Unidade não informada'}
                            {c.reclamanteWhatsapp ? ` • Wpp: ${c.reclamanteWhatsapp}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-2 min-w-0 border-t sm:border-t-0 sm:border-l border-slate-300 pt-2 sm:pt-0 sm:pl-3">
                        <div className="p-1.5 rounded-lg bg-white border border-slate-200 text-[#1c3220] shrink-0">
                          <Building2 className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                            Destinatário (Para quem foi)
                          </span>
                          <p className="font-bold text-slate-900 truncate">
                            {isSindicoOrAdm
                              ? c.moradorAcusadoNome || 'Responsável da Unidade'
                              : isFeedback || isFalarSindico
                              ? 'Sindicância / Administração'
                              : 'Unidade Notificada (Dados sob Sigilo LGPD)'}
                          </p>
                          <p className="text-[11px] text-amber-800 font-semibold truncate">
                            {c.blocoDestino || c.numeroDestino
                              ? `Bloco ${c.blocoDestino || '-'} • Unid. ${c.numeroDestino || '-'}`
                              : c.unidadeAcusada}
                            {isSindicoOrAdm && c.moradorAcusadoWhatsapp ? ` • Wpp: ${c.moradorAcusadoWhatsapp}` : ''}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Mensagem / Relato */}
                    <div className="bg-white border border-slate-200 p-3 rounded-xl space-y-2">
                      <p className="text-xs text-slate-800 leading-relaxed">
                        <strong className="text-[#1c3220]">Mensagem:</strong> "{c.relato}"
                      </p>

                      {/* Evidência Anexada (se houver) */}
                      {(c.evidenciaNome || c.evidenciaUrl) && (
                        <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-[11px] text-[#2d5a32] font-semibold">
                            {c.evidenciaUrl ? (
                              <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>Evidência para análise: {c.evidenciaNome || 'Imagem anexada'}</span>
                          </div>
                          {c.evidenciaUrl && (
                            <a
                              href={c.evidenciaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] bg-[#e8f0e6] text-[#2d5a32] px-2.5 py-1 rounded-lg font-bold hover:bg-emerald-200 transition self-start"
                            >
                              Ver Foto da Evidência
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Ações Rápidas do Síndico */}
                    {isSindicoOrAdm && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {/* Botão para Reclamação: Enviar Aviso Amigável ao Destinatário via wa.me */}
                      {!isFeedback && !isFalarSindico && (
                        <a
                          href={gerarMensagemAmigavelWhatsApp(c)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => marcarNotificadoWpp(c.id)}
                          className="text-[11px] bg-[#2d5a32] hover:bg-[#1f4223] text-white font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition shadow-2xs"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Enviar Aviso Amigável no WhatsApp (R$ 0,00)</span>
                        </a>
                      )}

                      {/* Botão para responder ao Morador Remetente no WhatsApp (se informou WhatsApp) */}
                      {c.reclamanteWhatsapp && (
                        <a
                          href={gerarLinkRespostaAoMorador(c)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] bg-[#1c3220] hover:bg-[#2d5a32] text-emerald-200 font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition shadow-2xs"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Responder Morador no WhatsApp</span>
                        </a>
                      )}

                      {!isFeedback && !c.precisaAtendimentoHumano && c.status !== 'resolvido' && (
                        <button
                          type="button"
                          onClick={() => escalarParaSindico(c.id)}
                          className="text-[11px] bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer transition border border-amber-300"
                        >
                          <UserCog className="w-3.5 h-3.5" />
                          <span>Em Análise pelo Síndico</span>
                        </button>
                      )}

                      {c.status !== 'resolvido' && (
                        <button
                          type="button"
                          onClick={() => marcarComoResolvido(c.id)}
                          className="text-[11px] bg-slate-100 hover:bg-emerald-700 text-slate-700 hover:text-white font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer transition border border-slate-200"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>Marcar como Analisado / Resolvido</span>
                        </button>
                      )}
                    </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      )}
      </>
      )}
    </div>
  );
};
