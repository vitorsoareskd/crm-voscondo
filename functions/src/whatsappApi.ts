import * as crypto from 'crypto';

const GRAPH_API_VERSION = 'v21.0';

export interface ReplyButton {
  id: string;
  title: string;
}

export interface MetaSendResult {
  ok: boolean;
  messageId?: string;
  error?: string;
}

/**
 * Valida a assinatura HMAC-SHA256 enviada pela Meta no cabeçalho X-Hub-Signature-256.
 */
export function verifyMetaSignature(
  rawBody: Buffer | undefined,
  signatureHeader: string | undefined,
  appSecret: string
): boolean {
  if (!appSecret) return true; // Caso App Secret ainda não esteja configurado em testes iniciais
  if (!rawBody || !signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const expected =
    'sha256=' + crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(signatureHeader, 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

/**
 * Normaliza números brasileiros para o formato E.164 sem '+' (ex: 5541999999999).
 */
export function normalizePhoneBR(phone?: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

/**
 * Compara dois telefones brasileiros tolerando a presença ou ausência do 9º dígito.
 */
export function phonesMatchBR(a?: string, b?: string): boolean {
  const na = normalizePhoneBR(a);
  const nb = normalizePhoneBR(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  // Compara últimos 8 dígitos (suficiente para tolerar 9º dígito em números locais do mesmo DDD)
  return na.slice(-8) === nb.slice(-8) && na.slice(0, 4) === nb.slice(0, 4);
}

async function callGraphMessages(
  phoneNumberId: string,
  accessToken: string,
  payload: Record<string, unknown>
): Promise<MetaSendResult> {
  const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${phoneNumberId}/messages`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        ...payload
      })
    });

    const data = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };

    if (!res.ok) {
      return {
        ok: false,
        error: data?.error?.message || `HTTP ${res.status}`
      };
    }

    return {
      ok: true,
      messageId: data?.messages?.[0]?.id
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Erro de rede ao contatar Meta Graph API'
    };
  }
}

/**
 * Envia mensagem de texto simples via Meta WhatsApp Cloud API.
 */
export async function sendTextMessage(
  phoneNumberId: string,
  accessToken: string,
  to: string,
  body: string
): Promise<MetaSendResult> {
  return callGraphMessages(phoneNumberId, accessToken, {
    to: normalizePhoneBR(to),
    type: 'text',
    text: {
      preview_url: false,
      body
    }
  });
}

/**
 * Envia mensagem interativa com até 3 botões clicáveis nativos no WhatsApp.
 */
export async function sendInteractiveButtons(
  phoneNumberId: string,
  accessToken: string,
  to: string,
  bodyText: string,
  buttons: ReplyButton[]
): Promise<MetaSendResult> {
  return callGraphMessages(phoneNumberId, accessToken, {
    to: normalizePhoneBR(to),
    type: 'interactive',
    interactive: {
      type: 'button',
      body: {
        text: bodyText
      },
      action: {
        buttons: buttons.slice(0, 3).map((b) => ({
          type: 'reply',
          reply: {
            id: b.id,
            title: b.title.slice(0, 20) // Limite oficial da Meta: 20 caracteres por botão
          }
        }))
      }
    }
  });
}

/**
 * Notifica o morador reclamado de forma proativa usando Template aprovado pela Meta.
 * Caso o template ainda não exista/esteja pendente e haja janela de 24h aberta, faz fallback para texto.
 */
export async function sendReclamacaoNoticeToResident(params: {
  phoneNumberId: string;
  accessToken: string;
  to: string;
  templateName: string;
  languageCode: string;
  condominioNome: string;
  unidadeDestino: string;
}): Promise<MetaSendResult> {
  const { phoneNumberId, accessToken, to, templateName, languageCode, condominioNome, unidadeDestino } = params;

  const templateResult = await callGraphMessages(phoneNumberId, accessToken, {
    to: normalizePhoneBR(to),
    type: 'template',
    template: {
      name: templateName || 'aviso_reclamacao_condominio',
      language: { code: languageCode || 'pt_BR' },
      components: [
        {
          type: 'body',
          parameters: [
            { type: 'text', text: condominioNome || 'Condomínio' },
            { type: 'text', text: unidadeDestino || 'sua unidade' }
          ]
        }
      ]
    }
  });

  if (templateResult.ok) return templateResult;

  // Fallback para texto direto caso a conversa já esteja na janela de 24h durante testes
  const fallbackText =
    `Olá! Informamos em nome da sindicância do *${condominioNome}* que foi registrada uma reclamação referente à unidade *${unidadeDestino}*.\n\n` +
    `O ocorrido será analisado pela administração e, caso comprovada a infração conforme o Regimento Interno, a unidade estará sujeita a autuação.\n\n` +
    `Esta mensagem é um aviso preventivo automático.`;

  return sendTextMessage(phoneNumberId, accessToken, to, fallbackText);
}

/**
 * Baixa a mídia (foto, vídeo ou print) da Meta Graph API para arquivar como evidência.
 */
export async function fetchMetaMediaBuffer(
  mediaId: string,
  accessToken: string
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  try {
    const metaRes = await fetch(`https://graph.facebook.com/${GRAPH_API_VERSION}/${mediaId}`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!metaRes.ok) return null;
    const metaJson = (await metaRes.json()) as { url?: string; mime_type?: string };
    if (!metaJson.url) return null;

    const fileRes = await fetch(metaJson.url, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!fileRes.ok) return null;
    const arrayBuffer = await fileRes.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      mimeType: metaJson.mime_type || 'application/octet-stream'
    };
  } catch {
    return null;
  }
}
