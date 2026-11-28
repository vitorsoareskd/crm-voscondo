import * as admin from 'firebase-admin';
import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import * as logger from 'firebase-functions/logger';
import {
  fetchMetaMediaBuffer,
  normalizePhoneBR,
  phonesMatchBR,
  sendInteractiveButtons,
  sendReclamacaoNoticeToResident,
  sendTextMessage,
  verifyMetaSignature
} from './whatsappApi';

admin.initializeApp();
const db = admin.firestore();

// Segredos gerenciados de forma segura pelo Firebase Secret Manager
const META_WHATSAPP_TOKEN = defineSecret('META_WHATSAPP_TOKEN');
const META_VERIFY_TOKEN = defineSecret('META_VERIFY_TOKEN');
const META_PHONE_NUMBER_ID = defineSecret('META_PHONE_NUMBER_ID');
const META_APP_SECRET = defineSecret('META_APP_SECRET');

// =========================================================================
// MENSAGENS EXATAS DO FLUXOGRAMA DO SÍNDICO
// =========================================================================
const MSG_SAUDACAO_PADRAO = 'Olá, tudo bem?\n\nEm que posso ajudar?';

const BOTOES_MENU_INICIAL = [
  { id: 'btn_feedback', title: 'Feedback' },
  { id: 'btn_reclamacao', title: 'Reclamação' },
  { id: 'btn_falar_comigo', title: 'Falar comigo' }
];

const MSG_FEEDBACK_INICIO =
  'Perfeito, sinta-se à vontade para me contar sua ideia / feedback.';

const MSG_RECLAMACAO_PASSO_1 =
  'Pode me dizer o apartamento e bloco que você gostaria de registrar a reclamação? Por gentileza anexe evidência para análise (foto, vídeo, prints...).';

const MSG_RECLAMACAO_PASSO_2 =
  'Compreendo, vou agilizar e contactar o morador. Obrigado por informar, ressalto que ficará apenas entre nós.';

const MSG_FALAR_COMIGO =
  'Perfeito! Já transferi seu atendimento para o Síndico. Pode enviar sua mensagem por aqui que ele responderá em breve.';

type EstadoConversa =
  | 'menu'
  | 'aguardando_feedback'
  | 'aguardando_reclamacao'
  | 'atendimento_humano';

interface SessaoBotWpp {
  telefone: string;
  estado: EstadoConversa;
  atualizadoEm: number;
  pausadoAte?: number;
  ultimoProtocoloId?: string;
}

interface MoradorRegistro {
  id: string;
  condominioId: string;
  condominioNome: string;
  bloco: string;
  unidade: string;
  nomeMorador: string;
  whatsapp: string;
  telefone?: string;
}

interface BotConfigDoc {
  condominioId?: string;
  condominioNome?: string;
  whatsappSindicoBot?: string;
  autoDisparoWpp?: boolean;
  metaPhoneNumberId?: string;
  metaTemplateReclamacao?: string;
  metaTemplateIdioma?: string;
}

function formatarDataBR(): string {
  return new Date().toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

interface ControleClienteDoc {
  wppAtivo?: boolean;
  wppBloqueado?: boolean;
  travarAoZerarTokens?: boolean;
  tokensComprados?: number;
  mensagensApiDisparadas?: number;
  mensagensEnviadasManual?: number;
  acessosApiWpp?: number;
}

/**
 * Verifica se o WhatsApp do condomínio/síndico está liberado (sem trava manual e com saldo de tokens se trava automática ativa).
 */
async function verificarTravaWppCondominio(condominioId: string): Promise<{
  bloqueado: boolean;
  motivo?: string;
}> {
  try {
    const docRef = db.collection('controleClientesSaude').doc(`CTRL-${condominioId}`);
    const snap = await docRef.get();
    if (!snap.exists) return { bloqueado: false };
    const data = (snap.data() as ControleClienteDoc) || {};

    if (data.wppBloqueado === true) {
      return { bloqueado: true, motivo: 'Trava manual ativada na aba Saúde VOS > Controle.' };
    }

    if (data.travarAoZerarTokens !== false) {
      const franquia = (Number(data.tokensComprados) || 0) * 100;
      const usadas = (Number(data.mensagensApiDisparadas) || 0) + (Number(data.mensagensEnviadasManual) || 0);
      if (franquia > 0 && usadas >= franquia) {
        return { bloqueado: true, motivo: 'Saldo de tokens de mensagens esgotado.' };
      }
      if (franquia === 0 && data.wppAtivo === true) {
        return { bloqueado: true, motivo: 'Nenhum token de mensagens disponível.' };
      }
    }
  } catch (err) {
    logger.warn('Erro ao verificar trava Wpp do condomínio:', err);
  }
  return { bloqueado: false };
}

/**
 * Contabiliza automaticamente cada acesso e mensagem disparada pela Meta API no controle do cliente/síndico.
 */
async function registrarConsumoApiWpp(
  condominioId: string,
  condominioNome: string,
  mensagensIncremento: number,
  acessoIncremento = 0
): Promise<void> {
  try {
    const docId = `CTRL-${condominioId}`;
    const docRef = db.collection('controleClientesSaude').doc(docId);
    const snap = await docRef.get();

    if (snap.exists) {
      await docRef.update({
        mensagensApiDisparadas: admin.firestore.FieldValue.increment(mensagensIncremento),
        acessosApiWpp: admin.firestore.FieldValue.increment(acessoIncremento),
        atualizadoEm: formatarDataBR()
      });
    } else {
      await docRef.set({
        id: docId,
        condominioId,
        nomeCliente: condominioNome,
        planoCobrado: 'Vos Essencial',
        valorMensalidade: 0,
        wppAtivo: true,
        wppMensalidade: 49.9,
        wppBloqueado: false,
        travarAoZerarTokens: false,
        tokensComprados: 0,
        mensagensApiDisparadas: mensagensIncremento,
        acessosApiWpp: acessoIncremento,
        acessosWppManual: 0,
        mensagensEnviadasManual: 0,
        historicoCobrancas: [],
        historicoTokens: [],
        atualizadoEm: formatarDataBR()
      });
    }
  } catch (err) {
    logger.warn('Erro ao contabilizar consumo da API Wpp:', err);
  }
}

async function carregarConfigBot(): Promise<BotConfigDoc> {
  try {
    const docSnap = await db.collection('sindicoBotConfig').doc('cfg-bot-01').get();
    if (docSnap.exists) {
      return (docSnap.data() as BotConfigDoc) || {};
    }
    const listSnap = await db.collection('sindicoBotConfig').limit(1).get();
    if (!listSnap.empty) {
      return (listSnap.docs[0].data() as BotConfigDoc) || {};
    }
  } catch (err) {
    logger.warn('Erro ao ler sindicoBotConfig:', err);
  }
  return {};
}

async function carregarMoradoresDoCondominio(condominioId?: string): Promise<MoradorRegistro[]> {
  const resultado: MoradorRegistro[] = [];
  try {
    const snap = condominioId
      ? await db.collection('condominios').where('id', '==', condominioId).get()
      : await db.collection('condominios').get();

    const docs = snap.empty ? (await db.collection('condominios').get()).docs : snap.docs;

    for (const d of docs) {
      const data = d.data() as {
        id?: string;
        nome?: string;
        moradores?: Array<{
          id?: string;
          bloco?: string;
          unidade?: string;
          nomeMorador?: string;
          whatsapp?: string;
          telefone?: string;
        }>;
      };
      const cId = data.id || d.id;
      const cNome = data.nome || 'Condomínio';
      if (Array.isArray(data.moradores)) {
        for (const m of data.moradores) {
          resultado.push({
            id: m.id || '',
            condominioId: cId,
            condominioNome: cNome,
            bloco: m.bloco || 'Único',
            unidade: m.unidade || '',
            nomeMorador: m.nomeMorador || 'Morador',
            whatsapp: m.whatsapp || m.telefone || '',
            telefone: m.telefone
          });
        }
      }
    }
  } catch (err) {
    logger.warn('Erro ao carregar moradores do Firestore:', err);
  }
  return resultado;
}

/**
 * Tenta extrair bloco e número do apartamento a partir do texto enviado pelo morador.
 */
function extrairBlocoEUnidade(texto: string): { bloco: string; unidade: string } {
  const blocoMatch = texto.match(/bloco\s*([a-z0-9]+)/i) || texto.match(/torre\s*([a-z0-9]+)/i);
  const unidMatch =
    texto.match(/(?:apto|apartamento|ap|unid|unidade|casa|sala)\.?\s*([0-9]+[a-z]?)/i) ||
    texto.match(/\b([0-9]{2,4}[a-z]?)\b/);

  return {
    bloco: blocoMatch ? blocoMatch[1].toUpperCase() : '',
    unidade: unidMatch ? unidMatch[1].toUpperCase() : ''
  };
}

function localizarMoradorDestino(
  moradores: MoradorRegistro[],
  blocoExtraido: string,
  unidadeExtraida: string
): MoradorRegistro | undefined {
  if (!unidadeExtraida) return undefined;
  const unidNorm = unidadeExtraida.replace(/\D/g, '') || unidadeExtraida.toLowerCase();
  const blocoNorm = blocoExtraido.toLowerCase().replace(/bloco|torre/g, '').trim();

  return moradores.find((m) => {
    const mUnid = (m.unidade || '').replace(/\D/g, '') || (m.unidade || '').toLowerCase();
    const unidadeBate = mUnid === unidNorm;
    if (!unidadeBate) return false;
    if (!blocoNorm) return true;
    const mBloco = (m.bloco || '').toLowerCase().replace(/bloco|torre/g, '').trim();
    return !mBloco || mBloco === 'único' || mBloco === 'unico' || mBloco.includes(blocoNorm);
  });
}

async function salvarEvidenciaNoStorage(
  mediaId: string,
  accessToken: string,
  protocoloId: string
): Promise<{ url?: string; nome: string }> {
  const media = await fetchMetaMediaBuffer(mediaId, accessToken);
  if (!media) {
    return { nome: `Evidência WhatsApp (${mediaId})` };
  }

  const ext = media.mimeType.split('/')[1]?.split(';')[0] || 'bin';
  const fileName = `${protocoloId}.${ext}`;

  try {
    const bucket = admin.storage().bucket();
    const filePath = `evidencias-bot/${fileName}`;
    const file = bucket.file(filePath);
    await file.save(media.buffer, {
      metadata: { contentType: media.mimeType }
    });
    const [signedUrl] = await file.getSignedUrl({
      action: 'read',
      expires: '03-01-2035'
    });
    return { url: signedUrl, nome: fileName };
  } catch (err) {
    logger.warn('Não foi possível salvar mídia no Storage:', err);
    return { nome: fileName };
  }
}

export const whatsappWebhook = onRequest(
  {
    region: 'southamerica-east1',
    secrets: [META_WHATSAPP_TOKEN, META_VERIFY_TOKEN, META_PHONE_NUMBER_ID, META_APP_SECRET],
    maxInstances: 10
  },
  async (req, res) => {
    // ---------------------------------------------------------------------
    // 1. VERIFICAÇÃO DO WEBHOOK (GET) — EXIGIDA PELA META
    // ---------------------------------------------------------------------
    if (req.method === 'GET') {
      const mode = req.query['hub.mode'];
      const token = req.query['hub.verify_token'];
      const challenge = req.query['hub.challenge'];

      if (mode === 'subscribe' && token === META_VERIFY_TOKEN.value()) {
        logger.info('Webhook WhatsApp verificado com sucesso pela Meta.');
        res.status(200).send(challenge);
        return;
      }

      logger.warn('Falha na verificação do Webhook Meta (verify_token inválido).');
      res.sendStatus(403);
      return;
    }

    if (req.method !== 'POST') {
      res.sendStatus(405);
      return;
    }

    // ---------------------------------------------------------------------
    // 2. VALIDAÇÃO DE ASSINATURA HMAC-SHA256 DA META
    // ---------------------------------------------------------------------
    const signature = req.header('x-hub-signature-256');
    const appSecret = META_APP_SECRET.value();
    if (appSecret && !verifyMetaSignature(req.rawBody, signature, appSecret)) {
      logger.warn('Assinatura X-Hub-Signature-256 inválida.');
      res.sendStatus(403);
      return;
    }

    // Responde 200 imediatamente se não houver mensagens (ex: status delivered/read)
    const entry = req.body?.entry?.[0];
    const change = entry?.changes?.[0]?.value;
    const message = change?.messages?.[0];

    if (!message || !message.from) {
      res.sendStatus(200);
      return;
    }

    const fromPhone = normalizePhoneBR(message.from);
    const contactName: string = change?.contacts?.[0]?.profile?.name || 'Morador';
    const config = await carregarConfigBot();
    const phoneNumberId =
      change?.metadata?.phone_number_id || config.metaPhoneNumberId || META_PHONE_NUMBER_ID.value();
    const accessToken = META_WHATSAPP_TOKEN.value();

    // Extrai texto, clique de botão ou mídia
    const buttonReplyId: string | undefined = message?.interactive?.button_reply?.id;
    const textBody: string =
      message?.text?.body ||
      message?.image?.caption ||
      message?.video?.caption ||
      message?.document?.caption ||
      '';
    const mediaId: string | undefined =
      message?.image?.id || message?.video?.id || message?.document?.id;

    const sessaoRef = db.collection('botConversasWpp').doc(fromPhone);
    const sessaoSnap = await sessaoRef.get();
    const agora = Date.now();
    let sessao: SessaoBotWpp = sessaoSnap.exists
      ? (sessaoSnap.data() as SessaoBotWpp)
      : { telefone: fromPhone, estado: 'menu', atualizadoEm: agora };

    // Expira sessões paradas há mais de 30 minutos (ou pausa humana após 2h)
    if (sessao.estado === 'atendimento_humano' && sessao.pausadoAte && agora < sessao.pausadoAte) {
      // Se o morador digitar "menu", volta ao bot; caso contrário, registra a mensagem/anexo no card do Kanban e deixa o Síndico conversar livremente
      if (textBody.trim().toLowerCase() !== 'menu') {
        if (sessao.ultimoProtocoloId && (textBody.trim() || mediaId)) {
          try {
            const cardRef = db.collection('chamadosBot').doc(sessao.ultimoProtocoloId);
            const cardSnap = await cardRef.get();
            if (cardSnap.exists) {
              const atual = cardSnap.data() as { relato?: string };
              const relatoBase =
                atual.relato && atual.relato !== 'Solicitou falar diretamente com o Síndico via WhatsApp.'
                  ? `${atual.relato}\n${textBody.trim()}`
                  : textBody.trim() || '(Anexo enviado pelo morador via WhatsApp)';

              const updatePayload: Record<string, unknown> = { relato: relatoBase };
              if (mediaId) {
                const uploaded = await salvarEvidenciaNoStorage(mediaId, accessToken, sessao.ultimoProtocoloId);
                if (uploaded.nome) updatePayload.evidenciaNome = uploaded.nome;
                if (uploaded.url) updatePayload.evidenciaUrl = uploaded.url;
              }
              await cardRef.update(updatePayload);
            }
          } catch (err) {
            logger.warn('Erro ao atualizar card de atendimento humano:', err);
          }
        }
        res.sendStatus(200);
        return;
      }
      sessao = { telefone: fromPhone, estado: 'menu', atualizadoEm: agora };
    } else if (agora - (sessao.atualizadoEm || 0) > 30 * 60 * 1000) {
      sessao = { telefone: fromPhone, estado: 'menu', atualizadoEm: agora };
    }

    const moradores = await carregarMoradoresDoCondominio(config.condominioId);
    const remetenteNaBase = moradores.find((m) => phonesMatchBR(m.whatsapp, fromPhone));
    const remetenteNome = remetenteNaBase?.nomeMorador || contactName;
    const remetenteUnidade = remetenteNaBase
      ? `${remetenteNaBase.bloco !== 'Único' ? `${remetenteNaBase.bloco} - ` : ''}Unid. ${remetenteNaBase.unidade}`
      : 'WhatsApp Externo';
    const condominioId = remetenteNaBase?.condominioId || config.condominioId || 'COND-101';
    const condominioNome = remetenteNaBase?.condominioNome || config.condominioNome || 'Condomínio';

    // Verifica trava manual ou saldo zerado de tokens antes de disparar qualquer mensagem pela API
    const trava = await verificarTravaWppCondominio(condominioId);
    if (trava.bloqueado) {
      logger.info(`Disparo Wpp bloqueado para ${condominioId}: ${trava.motivo}`);
      res.sendStatus(200);
      return;
    }

    try {
      // -------------------------------------------------------------------
      // ROTA A: CLIQUE NOS 3 BOTÕES INTERATIVOS
      // -------------------------------------------------------------------
      if (buttonReplyId === 'btn_feedback' || textBody.trim().toLowerCase() === 'feedback') {
        await sessaoRef.set({
          telefone: fromPhone,
          estado: 'aguardando_feedback',
          atualizadoEm: agora
        });
        const r = await sendTextMessage(phoneNumberId, accessToken, fromPhone, MSG_FEEDBACK_INICIO);
        if (r.ok) await registrarConsumoApiWpp(condominioId, condominioNome, 1, 0);
        res.sendStatus(200);
        return;
      }

      if (
        buttonReplyId === 'btn_reclamacao' ||
        textBody.trim().toLowerCase() === 'reclamação' ||
        textBody.trim().toLowerCase() === 'reclamacao'
      ) {
        await sessaoRef.set({
          telefone: fromPhone,
          estado: 'aguardando_reclamacao',
          atualizadoEm: agora
        });
        const r = await sendTextMessage(phoneNumberId, accessToken, fromPhone, MSG_RECLAMACAO_PASSO_1);
        if (r.ok) await registrarConsumoApiWpp(condominioId, condominioNome, 1, 0);
        res.sendStatus(200);
        return;
      }

      if (
        buttonReplyId === 'btn_falar_comigo' ||
        textBody.trim().toLowerCase() === 'falar comigo'
      ) {
        const protocoloId = `ATD-${agora.toString().slice(-5)}`;
        await db.collection('chamadosBot').doc(protocoloId).set({
          id: protocoloId,
          condominioId,
          tipo: 'falar_sindico',
          reclamanteUnidade: remetenteUnidade,
          reclamanteNome: remetenteNome,
          reclamanteWhatsapp: fromPhone,
          unidadeAcusada: 'Atendimento Direto c/ Síndico',
          moradorAcusadoNome: `Síndico (${config.whatsappSindicoBot || ''})`,
          moradorAcusadoWhatsapp: config.whatsappSindicoBot || '',
          categoria: 'Atendimento Direto c/ Síndico',
          relato: 'Solicitou falar diretamente com o Síndico via WhatsApp.',
          status: 'aguardando_sindico',
          notificacaoWppEnviada: false,
          precisaAtendimentoHumano: true,
          criadoEm: formatarDataBR()
        });

        await sessaoRef.set({
          telefone: fromPhone,
          estado: 'atendimento_humano',
          atualizadoEm: agora,
          pausadoAte: agora + 2 * 60 * 60 * 1000, // Pausa bot por 2h para atendimento humano
          ultimoProtocoloId: protocoloId
        });

        const r = await sendTextMessage(phoneNumberId, accessToken, fromPhone, MSG_FALAR_COMIGO);
        if (r.ok) await registrarConsumoApiWpp(condominioId, condominioNome, 1, 0);
        res.sendStatus(200);
        return;
      }

      // -------------------------------------------------------------------
      // ROTA B: RESPOSTA DO MORADOR NO FLUXO DE FEEDBACK
      // -------------------------------------------------------------------
      if (sessao.estado === 'aguardando_feedback') {
        const protocoloId = `FDB-${agora.toString().slice(-5)}`;
        let evidenciaUrl: string | undefined;
        let evidenciaNome: string | undefined;
        if (mediaId) {
          const uploaded = await salvarEvidenciaNoStorage(mediaId, accessToken, protocoloId);
          evidenciaUrl = uploaded.url;
          evidenciaNome = uploaded.nome;
        }

        await db.collection('chamadosBot').doc(protocoloId).set({
          id: protocoloId,
          condominioId,
          tipo: 'feedback',
          reclamanteUnidade: remetenteUnidade,
          reclamanteNome: remetenteNome,
          reclamanteWhatsapp: fromPhone,
          unidadeAcusada: 'Administração / Sindicância',
          moradorAcusadoNome: `Síndico (${config.whatsappSindicoBot || ''})`,
          moradorAcusadoWhatsapp: config.whatsappSindicoBot || '',
          categoria: 'Feedback/Sugestão',
          relato: textBody.trim() || '(Feedback em mídia recebido via WhatsApp)',
          ...(evidenciaNome ? { evidenciaNome } : {}),
          ...(evidenciaUrl ? { evidenciaUrl } : {}),
          status: 'aguardando_sindico',
          notificacaoWppEnviada: false,
          precisaAtendimentoHumano: false,
          criadoEm: formatarDataBR()
        });

        await sessaoRef.set({ telefone: fromPhone, estado: 'menu', atualizadoEm: agora });
        const r = await sendTextMessage(
          phoneNumberId,
          accessToken,
          fromPhone,
          `Muito obrigado pelo seu feedback! Registramos sob o protocolo *${protocoloId}* para análise da sindicância.`
        );
        if (r.ok) await registrarConsumoApiWpp(condominioId, condominioNome, 1, 0);
        res.sendStatus(200);
        return;
      }

      // -------------------------------------------------------------------
      // ROTA C: RESPOSTA DO MORADOR NO FLUXO DE RECLAMAÇÃO + DISPARO AO DESTINO
      // -------------------------------------------------------------------
      if (sessao.estado === 'aguardando_reclamacao') {
        const protocoloId = `BOT-${agora.toString().slice(-5)}`;
        const { bloco, unidade } = extrairBlocoEUnidade(textBody);
        const moradorDestino = localizarMoradorDestino(moradores, bloco, unidade);

        let evidenciaUrl: string | undefined;
        let evidenciaNome: string | undefined;
        if (mediaId) {
          const uploaded = await salvarEvidenciaNoStorage(mediaId, accessToken, protocoloId);
          evidenciaUrl = uploaded.url;
          evidenciaNome = uploaded.nome;
        }

        const unidadeAcusadaLabel = moradorDestino
          ? `${moradorDestino.bloco !== 'Único' ? `${moradorDestino.bloco} - ` : ''}Unid. ${moradorDestino.unidade}`
          : [bloco ? `Bloco ${bloco}` : '', unidade ? `Apto ${unidade}` : '']
              .filter(Boolean)
              .join(' - ') || 'Unidade informada no relato';

        let notificacaoEnviada = false;
        const telefoneDestino = normalizePhoneBR(moradorDestino?.whatsapp);

        // Dispara automaticamente para o morador reclamado (mantendo sigilo do reclamante)
        if (telefoneDestino && config.autoDisparoWpp !== false) {
          const envio = await sendReclamacaoNoticeToResident({
            phoneNumberId,
            accessToken,
            to: telefoneDestino,
            templateName: config.metaTemplateReclamacao || 'aviso_reclamacao_condominio',
            languageCode: config.metaTemplateIdioma || 'pt_BR',
            condominioNome,
            unidadeDestino: unidadeAcusadaLabel
          });
          notificacaoEnviada = envio.ok;
          if (!envio.ok) {
            logger.warn(`Falha ao notificar unidade destino (${telefoneDestino}): ${envio.error}`);
          }
        }

        // Grava chamado no Firestore (aparece na hora na Central do Síndico no ERP)
        await db.collection('chamadosBot').doc(protocoloId).set({
          id: protocoloId,
          condominioId,
          tipo: 'reclamacao',
          reclamanteUnidade: remetenteUnidade,
          reclamanteNome: remetenteNome,
          reclamanteWhatsapp: fromPhone,
          blocoDestino: moradorDestino?.bloco || bloco || '',
          numeroDestino: moradorDestino?.unidade || unidade || '',
          unidadeAcusada: unidadeAcusadaLabel,
          moradorAcusadoNome: moradorDestino?.nomeMorador || `Morador (${unidadeAcusadaLabel})`,
          moradorAcusadoWhatsapp: telefoneDestino || config.whatsappSindicoBot || '',
          categoria: 'Outros',
          relato: textBody.trim() || '(Reclamação enviada com mídia via WhatsApp)',
          ...(evidenciaNome ? { evidenciaNome } : {}),
          ...(evidenciaUrl ? { evidenciaUrl } : {}),
          status: notificacaoEnviada ? 'notificado_bot' : 'aguardando_sindico',
          notificacaoWppEnviada: notificacaoEnviada,
          precisaAtendimentoHumano: !notificacaoEnviada,
          criadoEm: formatarDataBR()
        });

        await sessaoRef.set({ telefone: fromPhone, estado: 'menu', atualizadoEm: agora });
        const r = await sendTextMessage(phoneNumberId, accessToken, fromPhone, MSG_RECLAMACAO_PASSO_2);
        const totalDisparadas = (r.ok ? 1 : 0) + (notificacaoEnviada ? 1 : 0);
        if (totalDisparadas > 0) {
          await registrarConsumoApiWpp(condominioId, condominioNome, totalDisparadas, 0);
        }
        res.sendStatus(200);
        return;
      }

      // -------------------------------------------------------------------
      // ROTA PADRÃO: ENVIA SAUDAÇÃO + 3 BOTÕES INTERATIVOS
      // -------------------------------------------------------------------
      await sessaoRef.set({ telefone: fromPhone, estado: 'menu', atualizadoEm: agora });
      const rMenu = await sendInteractiveButtons(
        phoneNumberId,
        accessToken,
        fromPhone,
        MSG_SAUDACAO_PADRAO,
        BOTOES_MENU_INICIAL
      );
      if (rMenu.ok) await registrarConsumoApiWpp(condominioId, condominioNome, 1, 1);
      res.sendStatus(200);
    } catch (err) {
      logger.error('Erro ao processar webhook WhatsApp:', err);
      res.sendStatus(200); // Sempre retorna 200 para a Meta não reenviar em loop infinito
    }
  }
);
