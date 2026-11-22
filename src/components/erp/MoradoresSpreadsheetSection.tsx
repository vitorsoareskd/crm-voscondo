import React, { useState, useRef, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { Condominio, MoradorCondominio } from '../../types';
import { saveDocumentToFirestore } from '../../lib/firebase';
import {
  FileSpreadsheet,
  Upload,
  Download,
  Plus,
  Trash2,
  Search,
  Users,
  CheckCircle2,
  Building2,
  Car,
  Mail,
  Phone,
  UserCheck,
  LayoutGrid,
  Table as TableIcon,
  Home,
  KeyRound,
  Sparkles,
  ClipboardPaste,
  ShieldCheck,
  Crown
} from 'lucide-react';

interface MoradoresSpreadsheetSectionProps {
  condominios: Condominio[];
  setCondominios: React.Dispatch<React.SetStateAction<Condominio[]>>;
  selectedCondoId?: string;
}

export const MoradoresSpreadsheetSection: React.FC<MoradoresSpreadsheetSectionProps> = ({
  condominios,
  setCondominios,
  selectedCondoId: initialCondoId
}) => {
  const [condominioSelecionadoId, setCondominioSelecionadoId] = useState<string>(
    initialCondoId || condominios[0]?.id || 'COND-101'
  );
  const [buscaMorador, setBuscaMorador] = useState('');
  const [filtroEspecificidade, setFiltroEspecificidade] = useState<string>('todos');
  const [filtroBloco, setFiltroBloco] = useState<string>('todos');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  // Formulário para adicionar morador manualmente
  const [bloco, setBloco] = useState('');
  const [unidade, setUnidade] = useState('');
  const [nomeMorador, setNomeMorador] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [especificidade, setEspecificidade] = useState<MoradorCondominio['especificidade']>('Morador');
  const [vagaGaragem, setVagaGaragem] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const condominioAtual =
    condominios.find((c) => c.id === condominioSelecionadoId) || condominios[0];

  const moradoresAtuais: MoradorCondominio[] = condominioAtual?.moradores || [];

  // Estatísticas Rápidas (KPIs)
  const totalUnidades = moradoresAtuais.length;
  const totalProprietarios = moradoresAtuais.filter(
    (m) => m.especificidade === 'Proprietário' || m.especificidade === 'Morador e Proprietário'
  ).length;
  const totalMoradoresInquilinos = moradoresAtuais.filter(
    (m) => m.especificidade === 'Morador' || m.especificidade === 'Inquilino'
  ).length;
  const totalVagasCadastradas = moradoresAtuais.filter((m) => m.vagaGaragem && m.vagaGaragem.trim() !== '').length;

  const blocosUnicos = Array.from(new Set(moradoresAtuais.map((m) => m.bloco || 'Único')));

  const salvarMoradoresNoCondominio = (novaLista: MoradorCondominio[]) => {
    if (!condominioAtual) return;
    try {
      const backupRaw = localStorage.getItem('vos_moradores_backup');
      const backupMap: Record<string, MoradorCondominio[]> = backupRaw ? JSON.parse(backupRaw) : {};
      backupMap[condominioAtual.id] = novaLista;
      localStorage.setItem('vos_moradores_backup', JSON.stringify(backupMap));
    } catch {}

    const condominioAtualizado: Condominio = { ...condominioAtual, moradores: novaLista };
    saveDocumentToFirestore('condominios', condominioAtualizado);

    setCondominios((prev) =>
      prev.map((c) => (c.id === condominioAtual.id ? condominioAtualizado : c))
    );
  };

  // Restaurar do backup local se condominioAtual.moradores estiver vazio mas existir backup salvo
  useEffect(() => {
    if (!condominioAtual) return;
    if (!condominioAtual.moradores || condominioAtual.moradores.length === 0) {
      try {
        const backupRaw = localStorage.getItem('vos_moradores_backup');
        if (backupRaw) {
          const backupMap: Record<string, MoradorCondominio[]> = JSON.parse(backupRaw);
          const salvos = backupMap[condominioAtual.id];
          if (Array.isArray(salvos) && salvos.length > 0) {
            setCondominios((prev) =>
              prev.map((c) => (c.id === condominioAtual.id ? { ...c, moradores: salvos } : c))
            );
          }
        }
      } catch {}
    }
  }, [condominioAtual?.id]);

  // Adicionar manualmente 1 morador
  const handleAddMoradorManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unidade.trim() || !condominioAtual) return;

    const novo: MoradorCondominio = {
      id: `MOR-${Date.now().toString().slice(-5)}`,
      condominioId: condominioAtual.id,
      condominioNome: condominioAtual.nome,
      bloco: bloco.trim() || 'Único',
      unidade: unidade.trim(),
      nomeMorador: nomeMorador.trim() || `Morador Unid. ${unidade.trim()}`,
      email: email.trim(),
      whatsapp: whatsapp.trim(),
      especificidade,
      vagaGaragem: vagaGaragem.trim()
    };

    const atualizados = [...moradoresAtuais, novo];
    salvarMoradoresNoCondominio(atualizados);

    setBloco('');
    setUnidade('');
    setNomeMorador('');
    setEmail('');
    setWhatsapp('');
    setVagaGaragem('');
    setNotice(`Morador da unidade ${novo.bloco} - ${novo.unidade} adicionado com sucesso!`);
    setTimeout(() => setNotice(null), 3500);
  };

  const handleRemoverMorador = (id: string) => {
    const atualizados = moradoresAtuais.filter((m) => m.id !== id);
    salvarMoradoresNoCondominio(atualizados);
  };

  // Aponta qual morador/proprietário da base é o Síndico Oficial do Condomínio (exclusivo para login na aba Síndico)
  const handleDefinirComoSindico = (moradorAlvo: MoradorCondominio) => {
    if (!condominioAtual) return;
    const jaEraSindico = Boolean(moradorAlvo.isSindico);

    // Se o mesmo proprietário possuir mais de uma unidade (mesmo e-mail ou mesmo CPF/nome), marca/desmarca o vínculo de síndico para a pessoa
    const emailAlvo = (moradorAlvo.email || '').trim().toLowerCase();
    const docAlvo = (moradorAlvo.documento || '').replace(/\D/g, '');
    const nomeAlvo = (moradorAlvo.nomeMorador || '').trim().toLowerCase();

    const atualizados = moradoresAtuais.map((m) => {
      const mesmoCadastro =
        m.id === moradorAlvo.id ||
        (emailAlvo && (m.email || '').trim().toLowerCase() === emailAlvo) ||
        (docAlvo && docAlvo.length >= 6 && (m.documento || '').replace(/\D/g, '') === docAlvo) ||
        (nomeAlvo && (m.nomeMorador || '').trim().toLowerCase() === nomeAlvo);

      if (jaEraSindico) {
        return mesmoCadastro ? { ...m, isSindico: false } : m;
      }
      return { ...m, isSindico: mesmoCadastro };
    });

    try {
      const backupRaw = localStorage.getItem('vos_moradores_backup');
      const backupMap: Record<string, MoradorCondominio[]> = backupRaw ? JSON.parse(backupRaw) : {};
      backupMap[condominioAtual.id] = atualizados;
      localStorage.setItem('vos_moradores_backup', JSON.stringify(backupMap));
    } catch {}

    const condominioAtualizado: Condominio = jaEraSindico
      ? { ...condominioAtual, moradores: atualizados }
      : {
          ...condominioAtual,
          moradores: atualizados,
          sindicoResponsavel: moradorAlvo.nomeMorador || condominioAtual.sindicoResponsavel,
          emailCondominio: moradorAlvo.email || condominioAtual.emailCondominio,
          numeroCondominio: moradorAlvo.whatsapp || moradorAlvo.telefone || condominioAtual.numeroCondominio
        };

    saveDocumentToFirestore('condominios', condominioAtualizado);
    setCondominios((prev) =>
      prev.map((c) => (c.id === condominioAtual.id ? condominioAtualizado : c))
    );

    if (jaEraSindico) {
      setNotice(`Acesso de Síndico removido de "${moradorAlvo.nomeMorador}".`);
    } else {
      setNotice(
        `★ "${moradorAlvo.nomeMorador}" (Unid. ${moradorAlvo.unidade}) foi apontado como Síndico Oficial de ${condominioAtual.nome}! Apenas este cadastro poderá fazer login na página de Síndico.`
      );
    }
    setTimeout(() => setNotice(null), 4500);
  };

  const sindicoApontadoAtual = moradoresAtuais.find((m) => m.isSindico);

  const handleLimparTodosMoradores = () => {
    if (!condominioAtual) return;
    if (window.confirm(`Deseja realmente limpar todos os moradores importados de "${condominioAtual.nome}"?`)) {
      salvarMoradoresNoCondominio([]);
      setNotice('Lista de moradores limpa.');
      setTimeout(() => setNotice(null), 3000);
    }
  };

  // Normalizar especificidade vinda do Excel
  const normalizarEspecificidade = (valorBruto: string): MoradorCondominio['especificidade'] => {
    const v = (valorBruto || '').toLowerCase().trim();
    if (v.includes('ambos') || (v.includes('morador') && v.includes('propriet'))) {
      return 'Morador e Proprietário';
    }
    if (v.includes('propriet')) return 'Proprietário';
    if (v.includes('inquilino') || v.includes('locat')) return 'Inquilino';
    return 'Morador';
  };

  // Separa uma célula "Unidades" que pode conter 1 ou mais unidades para o mesmo proprietário/morador.
  // Exemplos suportados sem erro de leitura:
  // - "101 (Proprietário)"
  // - "Bloco A - 101 (Proprietário)"
  // - "Bloco A - 101 (Proprietário), Bloco B - 202 (Proprietário)"
  // - "101, 102 (Proprietário)" ou "Bloco A 101 / Bloco A 102 (Proprietário)"
  // - "Bloco A - Apto 101 (Inquilino); Bloco A - Apto 102 (Proprietário)"
  const interpretarMultiplasUnidades = (raw: string, fallbackBloco?: string, fallbackVinculo?: string) => {
    const textoOriginal = (raw || '').trim();
    if (!textoOriginal) {
      return [
        {
          bloco: fallbackBloco?.trim() || 'Único',
          unidade: '',
          vinculo: fallbackVinculo?.trim() || ''
        }
      ];
    }

    // Se houver um vínculo final entre parênteses no fim da célula (ex: "101, 102 (Proprietário)"), guarda como padrão para os itens sem ( ) próprio
    const matchVinculoGlobal = textoOriginal.match(/\(([^)]+)\)\s*$/);
    const vinculoGlobal = matchVinculoGlobal ? matchVinculoGlobal[1].trim() : fallbackVinculo?.trim() || '';

    // Divide múltiplas unidades separadas por vírgula, ponto-e-vírgula, barra (" / ") ou quebra de linha (fora de parênteses)
    const partes = textoOriginal
      .split(/\r?\n|;|,(?![^(]*\))|\s+\/\s+/)
      .map((p) => p.trim())
      .filter(Boolean);

    const lista = partes.length > 0 ? partes : [textoOriginal];
    let ultimoBlocoDetectado = fallbackBloco?.trim() || 'Único';

    return lista.map((item) => {
      const comVinculo = item.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
      const unidadeTxt = (comVinculo ? comVinculo[1] : item).trim();
      const vinculoItem = (comVinculo ? comVinculo[2] : vinculoGlobal).trim();

      // Reconhece formatos: "Bloco A - 101", "Bloco A 101", "Torre 1 - Apto 202", "BL B / 304", "A - 101"
      const comBlocoExplicito =
        unidadeTxt.match(
          /^(?:(bloco|torre|quadra|bl\.?)\s*([^\s\-–/:]+))\s*[-–/:]?\s*(?:(?:apto|apartamento|unidade|unid\.?|casa|lote|ap\.?)\s*)?(.+)$/i
        ) ||
        unidadeTxt.match(
          /^([A-Za-z0-9]{1,4})\s*[-–/]\s*(?:(?:apto|apartamento|unidade|unid\.?|casa|lote|ap\.?)\s*)?(\d+[A-Za-z0-9\-]*)$/i
        );

      let blocoItem = ultimoBlocoDetectado;
      let numeroUnidade = unidadeTxt.replace(/^(?:apto|apartamento|unidade|unid\.?|casa|lote|ap\.?)\s*/i, '').trim();

      if (comBlocoExplicito) {
        if (comBlocoExplicito.length === 4) {
          const prefixo = comBlocoExplicito[1].toLowerCase().startsWith('torre')
            ? 'Torre'
            : comBlocoExplicito[1].toLowerCase().startsWith('quadra')
            ? 'Quadra'
            : 'Bloco';
          blocoItem = `${prefixo} ${comBlocoExplicito[2].trim()}`;
          numeroUnidade = comBlocoExplicito[3].trim();
        } else if (comBlocoExplicito.length === 3) {
          blocoItem = `Bloco ${comBlocoExplicito[1].trim()}`;
          numeroUnidade = comBlocoExplicito[2].trim();
        }
        ultimoBlocoDetectado = blocoItem;
      }

      return {
        bloco: blocoItem || 'Único',
        unidade: numeroUnidade || unidadeTxt,
        vinculo: vinculoItem
      };
    });
  };

  // Divide texto TSV do Google Planilhas respeitando células com quebras de linha entre aspas ("...")
  const parseLinhasPlanilhaColada = (rawText: string): string[][] => {
    const rows: string[][] = [];
    let curRow: string[] = [];
    let curCell = '';
    let inQuotes = false;

    for (let i = 0; i < rawText.length; i++) {
      const ch = rawText[i];
      const next = rawText[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          curCell += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          curCell += ch;
        }
      } else {
        if (ch === '"' && curCell.length === 0) {
          inQuotes = true;
        } else if (ch === '\t') {
          curRow.push(curCell.trim());
          curCell = '';
        } else if (ch === '\r' && next === '\n') {
          curRow.push(curCell.trim());
          if (curRow.some((c) => c.length > 0)) rows.push(curRow);
          curRow = [];
          curCell = '';
          i++;
        } else if (ch === '\n') {
          curRow.push(curCell.trim());
          if (curRow.some((c) => c.length > 0)) rows.push(curRow);
          curRow = [];
          curCell = '';
        } else {
          curCell += ch;
        }
      }
    }
    curRow.push(curCell.trim());
    if (curRow.some((c) => c.length > 0)) rows.push(curRow);
    return rows;
  };

  // Importar via Ctrl+C + Ctrl+V direto do Google Planilhas / Excel (separado por TAB)
  const handleImportarTextoColado = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteText.trim() || !condominioAtual) return;

    const linhasParsed = parseLinhasPlanilhaColada(pasteText);
    if (linhasParsed.length === 0) return;

    const novosImportados: MoradorCondominio[] = [];

    linhasParsed.forEach((rawCols, idx) => {
      const cols = rawCols.length === 1 && rawCols[0].includes(';') ? rawCols[0].split(';').map((s) => s.trim()) : rawCols;
      const c0 = (cols[0] || '').trim();
      const c1 = (cols[1] || '').trim();

      // Ignorar linha de cabeçalho caso o usuário tenha copiado os títulos junto
      if (
        idx === 0 &&
        (c0.toLowerCase().includes('unidade') ||
          c0.toLowerCase().includes('bloco') ||
          c1.toLowerCase() === 'nome')
      ) {
        return;
      }

      const colUnidadeBruta = c0;
      const colNome = c1;
      const colEmail = (cols[2] || '').trim();
      const colTelefone = (cols[3] || '').trim();
      const colCelular = (cols[4] || '').trim();
      const colDocumento = (cols[5] || '').trim();
      const colVaga = (cols[6] || '').trim();

      if (!colUnidadeBruta && !colNome && !colEmail && !colCelular && !colTelefone) return;

      const unidadesDesmembradas = interpretarMultiplasUnidades(colUnidadeBruta);
      const vagasSeparadas = colVaga
        ? colVaga.split(/[,;/\n]+/).map((v) => v.trim()).filter(Boolean)
        : [];

      unidadesDesmembradas.forEach((uObj, uIdx) => {
        const numUnid = uObj.unidade || String(idx + 1);
        const vagaDaUnidade =
          unidadesDesmembradas.length > 1 && vagasSeparadas.length === unidadesDesmembradas.length
            ? vagasSeparadas[uIdx]
            : colVaga;

        novosImportados.push({
          id: `PASTE-${Date.now()}-${idx}-${uIdx}`,
          condominioId: condominioAtual.id,
          condominioNome: condominioAtual.nome,
          bloco: uObj.bloco,
          unidade: numUnid,
          nomeMorador: colNome || `Morador Unid. ${numUnid}`,
          email: colEmail,
          whatsapp: colCelular || colTelefone,
          telefone: colTelefone,
          documento: colDocumento,
          especificidade: normalizarEspecificidade(uObj.vinculo),
          vagaGaragem: vagaDaUnidade
        });
      });
    });

    if (novosImportados.length === 0) {
      alert('Nenhuma linha válida identificada no texto colado.');
      return;
    }

    salvarMoradoresNoCondominio([...moradoresAtuais, ...novosImportados]);
    setPasteText('');
    setShowPasteBox(false);
    setNotice(
      `Dados colados do Google Planilhas com sucesso! ${novosImportados.length} unidade(s) importada(s) para "${condominioAtual.nome}".`
    );
    setTimeout(() => setNotice(null), 5000);
  };

  // Importar Planilha Excel (.xlsx, .xls, .csv)
  const handleExcelUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !condominioAtual) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const jsonRows = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: '' });

        if (!jsonRows || jsonRows.length === 0) {
          alert('A planilha selecionada está vazia.');
          return;
        }

        const normalizarChave = (k: string) =>
          k
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim();

        const novosImportados: MoradorCondominio[] = [];

        jsonRows.forEach((row, index) => {
          const keys = Object.keys(row);
          const findVal = (termos: string[], excluir: string[] = []) => {
            const foundKey = keys.find((k) => {
              const normKey = normalizarChave(k);
              if (excluir.some((x) => normKey.includes(x))) return false;
              return termos.some((t) => normKey.includes(t));
            });
            return foundKey ? String(row[foundKey] ?? '').trim() : '';
          };

          // Colunas esperadas: Unidades (ou Bloco & Unidade) | Nome | Email | Telefone | Telefone Celular | Documento | Vaga Garagem
          // Se houver coluna separada de Bloco ou Especificidade, também aproveita sem erro
          const colBlocoSeparado = findVal(['bloco', 'torre', 'quadra'], ['unidade', 'apto', 'apartamento']);
          const colUnidadeBruta =
            findVal(['unidade', 'bloco & unidade', 'bloco e unidade', 'apto', 'apartamento', 'casa', 'lote']) ||
            colBlocoSeparado;
          const colVinculoSeparado = findVal(['especificidade', 'vinculo', 'perfil', 'tipo']);
          const colNome = findVal(['nome', 'morador', 'condomino', 'responsavel']);
          const colEmail = findVal(['email', 'e-mail', 'correio']);
          const colCelular = findVal(['celular', 'whatsapp', 'wpp']);
          const colTelefone = findVal(['telefone', 'fone', 'contato'], ['celular', 'whatsapp']);
          const colDocumento = findVal(['documento', 'cpf', 'cnpj']);
          const colVaga = findVal(['vaga', 'garagem', 'estacionamento', 'box']);

          if (!colUnidadeBruta && !colNome && !colEmail && !colCelular && !colTelefone) return;

          const unidadesDesmembradas = interpretarMultiplasUnidades(
            colUnidadeBruta,
            colBlocoSeparado || undefined,
            colVinculoSeparado || undefined
          );
          const vagasSeparadas = colVaga
            ? colVaga.split(/[,;/\n]+/).map((v) => v.trim()).filter(Boolean)
            : [];

          unidadesDesmembradas.forEach((uObj, uIdx) => {
            const numUnid = uObj.unidade || String(index + 1);
            const vagaDaUnidade =
              unidadesDesmembradas.length > 1 && vagasSeparadas.length === unidadesDesmembradas.length
                ? vagasSeparadas[uIdx]
                : colVaga;

            novosImportados.push({
              id: `IMP-${Date.now()}-${index}-${uIdx}`,
              condominioId: condominioAtual.id,
              condominioNome: condominioAtual.nome,
              bloco: uObj.bloco,
              unidade: numUnid,
              nomeMorador: colNome || `Morador Unid. ${numUnid}`,
              email: colEmail,
              whatsapp: colCelular || colTelefone,
              telefone: colTelefone,
              documento: colDocumento,
              especificidade: normalizarEspecificidade(uObj.vinculo),
              vagaGaragem: vagaDaUnidade
            });
          });
        });

        if (novosImportados.length === 0) {
          alert('Não foi possível identificar linhas válidas na planilha.');
          return;
        }

        salvarMoradoresNoCondominio([...moradoresAtuais, ...novosImportados]);
        setNotice(
          `Planilha Excel importada com sucesso! ${novosImportados.length} moradores vinculados ao condomínio "${condominioAtual.nome}".`
        );
        setTimeout(() => setNotice(null), 5000);
      } catch (err) {
        console.error('Erro ao ler arquivo Excel:', err);
        alert('Erro ao processar a planilha Excel. Verifique se o arquivo é .xlsx, .xls ou .csv.');
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // Baixar Modelo Excel (.xlsx) pronto para preenchimento
  const handleDownloadModeloExcel = () => {
    const dadosExemplo = [
      {
        Unidades: '101 (Proprietário)',
        Nome: 'Maria Oliveira',
        Email: 'maria@email.com',
        Telefone: '4133330001',
        'Telefone Celular': '5541999990001',
        Documento: '000.000.000-00',
        'vaga garagem': 'G1-01'
      },
      {
        Unidades: '102 (Inquilino)',
        Nome: 'João Santos',
        Email: 'joao@email.com',
        Telefone: '',
        'Telefone Celular': '5541999990002',
        Documento: '000.000.000-00',
        'vaga garagem': 'G1-02'
      }
    ];

    const ws = XLSX.utils.json_to_sheet(dadosExemplo);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Moradores_Condominio');
    XLSX.writeFile(wb, `Modelo_Moradores_${condominioAtual?.id || 'Condominio'}.xlsx`);
  };

  // Exportar tabela atual em Excel (.xlsx) no mesmo formato da importação
  const handleExportarTabelaExcel = () => {
    if (!condominioAtual || moradoresAtuais.length === 0) return;

    const dadosExport = moradoresAtuais.map((m) => {
      const unidadeBase = m.bloco && m.bloco !== 'Único' ? `${m.bloco} - ${m.unidade}` : m.unidade;
      const vinculo =
        m.especificidade === 'Morador e Proprietário' ? 'Proprietário e Morador' : m.especificidade;
      return {
        Unidades: `${unidadeBase} (${vinculo})`,
        Nome: m.nomeMorador,
        Email: m.email,
        Telefone: m.telefone || '',
        'Telefone Celular': m.whatsapp,
        Documento: m.documento || '',
        'vaga garagem': m.vagaGaragem
      };
    });

    const ws = XLSX.utils.json_to_sheet(dadosExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Moradores');
    XLSX.writeFile(wb, `Base_Moradores_${condominioAtual.nome.replace(/\s+/g, '_')}.xlsx`);
  };

  const getIniciais = (nome: string) => {
    const partes = (nome || 'M').trim().split(' ');
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return `${partes[0][0] || ''}${partes[partes.length - 1][0] || ''}`.toUpperCase();
  };

  const moradoresFiltrados = moradoresAtuais.filter((m) => {
    const termo = buscaMorador.toLowerCase();
    const matchBusca =
      m.bloco.toLowerCase().includes(termo) ||
      m.unidade.toLowerCase().includes(termo) ||
      m.nomeMorador.toLowerCase().includes(termo) ||
      m.email.toLowerCase().includes(termo) ||
      m.whatsapp.toLowerCase().includes(termo) ||
      m.vagaGaragem.toLowerCase().includes(termo);

    const matchEspec =
      filtroEspecificidade === 'todos' || m.especificidade === filtroEspecificidade;

    const matchBloco = filtroBloco === 'todos' || m.bloco === filtroBloco;

    return matchBusca && matchEspec && matchBloco;
  });

  return (
    <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
      {/* Banner Superior Premium */}
      <div className="bg-linear-to-r from-[#1c3220] via-[#234228] to-[#2d5a32] px-6 py-5 text-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="bg-white/15 backdrop-blur-md p-3 rounded-2xl border border-white/20 shadow-inner shrink-0">
              <FileSpreadsheet className="w-6 h-6 text-emerald-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                  Base de Unidades, Moradores, Proprietários & Vagas
                </h3>
                <span className="text-[10px] bg-emerald-400/20 text-emerald-200 px-2.5 py-0.5 rounded-full font-bold border border-emerald-300/30 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-300" />
                  Sincronizado c/ Chatbot & Garagem
                </span>
              </div>
              <p className="text-xs text-emerald-100/80 mt-0.5">
                Importação inteligente via Excel (`.xlsx`, `.xls`, `.csv`) com vínculo automático de Blocos, Unidades, Contatos e Vagas.
              </p>
            </div>
          </div>

          {/* Seletor de Condomínio Destacado */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-2 bg-black/25 backdrop-blur-xs px-3.5 py-2 rounded-2xl border border-white/15">
              <Building2 className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="text-left">
                <span className="block text-[9px] uppercase tracking-wider text-emerald-200 font-bold">
                  Condomínio Ativo
                </span>
                <select
                  value={condominioAtual?.id || ''}
                  onChange={(e) => setCondominioSelecionadoId(e.target.value)}
                  className="bg-transparent text-xs font-extrabold text-white outline-hidden cursor-pointer pr-2"
                >
                  {condominios.map((c) => (
                    <option key={c.id} value={c.id} className="text-slate-900 font-semibold">
                      [{c.id}] {c.nome}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleExcelUpload}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => setShowPasteBox((prev) => !prev)}
              className="px-3.5 py-2.5 bg-white/15 hover:bg-white/25 text-white border border-white/25 rounded-2xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition"
              title="Colar linhas copiadas (Ctrl+C / Ctrl+V) do Google Planilhas ou Excel"
            >
              <ClipboardPaste className="w-4 h-4 text-amber-300" />
              <span>Colar Google Planilhas</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-2xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition shadow-sm"
            >
              <Upload className="w-4 h-4" />
              <span>Importar Excel</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadModeloExcel}
              className="px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-2xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
              title="Baixar planilha modelo pronta para preencher no Excel"
            >
              <Download className="w-3.5 h-3.5 text-emerald-300" />
              <span>Modelo</span>
            </button>

            {moradoresAtuais.length > 0 && (
              <button
                type="button"
                onClick={handleExportarTabelaExcel}
                className="px-3.5 py-2.5 bg-emerald-950/60 hover:bg-emerald-950 text-emerald-200 border border-emerald-500/30 rounded-2xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Exportar ({moradoresAtuais.length})</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="p-6 space-y-5 bg-linear-to-b from-[#f8faf6] to-white">
        {notice && (
          <div className="bg-emerald-900 text-emerald-50 px-4 py-3 rounded-2xl text-xs font-bold flex items-center justify-between shadow-sm border border-emerald-700 animate-in fade-in duration-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{notice}</span>
            </div>
            <button onClick={() => setNotice(null)} className="text-emerald-300 hover:text-white text-xs font-bold">
              ✕
            </button>
          </div>
        )}

        {/* Cards de KPIs Estéticos */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Unidades Mapeadas
              </span>
              <span className="text-2xl font-black text-[#1c3220] font-mono mt-0.5 block">
                {totalUnidades}
              </span>
              <span className="text-[11px] text-emerald-700 font-semibold">
                {blocosUnicos.length} {blocosUnicos.length === 1 ? 'bloco ativo' : 'blocos ativos'}
              </span>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-[#e8f0e6] text-[#2d5a32] flex items-center justify-center">
              <Home className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Proprietários
              </span>
              <span className="text-2xl font-black text-amber-600 font-mono mt-0.5 block">
                {totalProprietarios}
              </span>
              <span className="text-[11px] text-slate-500 font-medium">
                Titulares / Condôminos
              </span>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200/60 flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Moradores / Inquilinos
              </span>
              <span className="text-2xl font-black text-blue-600 font-mono mt-0.5 block">
                {totalMoradoresInquilinos}
              </span>
              <span className="text-[11px] text-slate-500 font-medium">
                Residentes ativos
              </span>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200/60 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Vagas Vinculadas
              </span>
              <span className="text-2xl font-black text-[#2d5a32] font-mono mt-0.5 block">
                {totalVagasCadastradas}
              </span>
              <span className="text-[11px] text-slate-500 font-medium">
                Boxes de estacionamento
              </span>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-[#2d5a32] border border-emerald-200/60 flex items-center justify-center">
              <Car className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Barra de Indicação de Quem é o Síndico Oficial do Condomínio (Exclusividade de Login) */}
        {moradoresAtuais.length > 0 && (
          <div className="bg-amber-50/90 border border-amber-300 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-start sm:items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-500 text-slate-950 shrink-0 shadow-2xs">
                <Crown className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                  <span>Síndico Oficial Autorizado para Login na Página de Síndico:</span>
                  {sindicoApontadoAtual ? (
                    <span className="bg-[#1c3220] text-amber-300 px-2.5 py-0.5 rounded-full text-[11px] font-bold">
                      ★ {sindicoApontadoAtual.nomeMorador} (Unid. {sindicoApontadoAtual.unidade})
                    </span>
                  ) : (
                    <span className="bg-rose-100 text-rose-800 border border-rose-300 px-2 py-0.5 rounded-full text-[10px] font-bold">
                      Nenhum apontado na tabela abaixo
                    </span>
                  )}
                </h4>
                <p className="text-[11px] text-amber-900/90 mt-0.5">
                  Selecione no menu ao lado ou clique no botão <strong>"Apontar Síndico"</strong> na linha do morador. <strong>Apenas o cadastro apontado como Síndico</strong> terá acesso ao login na aba Síndico (todos os demais cadastros ficam bloqueados para logar como Síndico).
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                value={sindicoApontadoAtual?.id || ''}
                onChange={(e) => {
                  const idEscolhido = e.target.value;
                  if (!idEscolhido && sindicoApontadoAtual) {
                    handleDefinirComoSindico(sindicoApontadoAtual);
                    return;
                  }
                  const alvo = moradoresAtuais.find((m) => m.id === idEscolhido);
                  if (alvo && !alvo.isSindico) {
                    handleDefinirComoSindico(alvo);
                  }
                }}
                className="bg-white border border-amber-400 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 cursor-pointer outline-hidden focus:ring-2 focus:ring-[#2d5a32]"
              >
                <option value="">-- Apontar quem é o Síndico na Base --</option>
                {moradoresAtuais.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.isSindico ? '★ [SÍNDICO] ' : ''}Unid. {m.unidade} — {m.nomeMorador} ({m.email || 'sem e-mail'})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Barra de Controles: Busca, Filtros, Alternador Cards/Tabela e Botão Novo */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 absolute left-3.5 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar unidade, morador, vaga, WhatsApp..."
                value={buscaMorador}
                onChange={(e) => setBuscaMorador(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-[#f8faf6] rounded-xl border border-slate-200 text-xs font-medium text-slate-800 outline-hidden focus:ring-2 focus:ring-[#2d5a32] focus:bg-white transition"
              />
            </div>

            {/* Filtro por Bloco */}
            {blocosUnicos.length > 1 && (
              <select
                value={filtroBloco}
                onChange={(e) => setFiltroBloco(e.target.value)}
                className="px-3 py-2 bg-[#f8faf6] border border-slate-200 rounded-xl text-xs font-bold text-slate-700 cursor-pointer outline-hidden focus:ring-2 focus:ring-[#2d5a32]"
              >
                <option value="todos">Todos os Blocos ({blocosUnicos.length})</option>
                {blocosUnicos.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            )}

            {/* Pills de Especificidade */}
            <div className="flex items-center bg-[#f2f5f1] p-1 rounded-xl border border-slate-200/80 overflow-x-auto">
              {[
                { id: 'todos', label: 'Todos' },
                { id: 'Morador', label: 'Moradores' },
                { id: 'Proprietário', label: 'Proprietários' },
                { id: 'Morador e Proprietário', label: 'Morador & Prop.' },
                { id: 'Inquilino', label: 'Inquilinos' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFiltroEspecificidade(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                    filtroEspecificidade === tab.id
                      ? 'bg-[#1c3220] text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2">
            {/* Alternador de Visualização (Tabela vs Cards) */}
            <div className="flex items-center bg-[#f2f5f1] p-1 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition ${
                  viewMode === 'table'
                    ? 'bg-white text-[#1c3220] shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Visualizar em Planilha Moderna"
              >
                <TableIcon className="w-3.5 h-3.5" />
                <span>Planilha</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition ${
                  viewMode === 'cards'
                    ? 'bg-white text-[#1c3220] shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Visualizar em Cartões de Unidades"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Cards</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowAddForm(!showAddForm)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition border ${
                showAddForm
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-[#2d5a32] hover:bg-[#1c3220] text-white border-[#2d5a32]'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddForm ? 'Fechar Cadastro' : 'Nova Unidade'}</span>
            </button>

            {moradoresAtuais.length > 0 && (
              <button
                type="button"
                onClick={handleLimparTodosMoradores}
                className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl border border-transparent hover:border-rose-200 transition cursor-pointer"
                title="Limpar toda a tabela deste condomínio"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Formulário Expansível para Adicionar Manualmente */}
        {showAddForm && (
          <form
            onSubmit={handleAddMoradorManual}
            className="bg-[#f2f5f1] border border-[#2d5a32]/25 p-4 rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end shadow-inner animate-in fade-in duration-150"
          >
            <div className="lg:col-span-1">
              <label className="text-[10px] font-bold text-slate-700 uppercase block mb-1">Bloco *</label>
              <input
                type="text"
                placeholder="Bloco A"
                value={bloco}
                onChange={(e) => setBloco(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-2 text-xs text-slate-900 outline-hidden focus:ring-2 focus:ring-[#2d5a32]"
              />
            </div>

            <div className="lg:col-span-1">
              <label className="text-[10px] font-bold text-slate-700 uppercase block mb-1">Unidade *</label>
              <input
                type="text"
                required
                placeholder="101"
                value={unidade}
                onChange={(e) => setUnidade(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-900 outline-hidden focus:ring-2 focus:ring-[#2d5a32]"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="text-[10px] font-bold text-slate-700 uppercase block mb-1">Nome do Morador</label>
              <input
                type="text"
                placeholder="Nome completo"
                value={nomeMorador}
                onChange={(e) => setNomeMorador(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-2 text-xs text-slate-900 outline-hidden focus:ring-2 focus:ring-[#2d5a32]"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="text-[10px] font-bold text-slate-700 uppercase block mb-1">E-mail</label>
              <input
                type="email"
                placeholder="morador@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-2 text-xs text-slate-900 outline-hidden focus:ring-2 focus:ring-[#2d5a32]"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="text-[10px] font-bold text-slate-700 uppercase block mb-1">WhatsApp</label>
              <input
                type="text"
                placeholder="5541999999999"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-mono text-slate-900 outline-hidden focus:ring-2 focus:ring-[#2d5a32]"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="text-[10px] font-bold text-slate-700 uppercase block mb-1">Especificidade</label>
              <select
                value={especificidade}
                onChange={(e) => setEspecificidade(e.target.value as MoradorCondominio['especificidade'])}
                className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-900 outline-hidden focus:ring-2 focus:ring-[#2d5a32]"
              >
                <option value="Morador">Morador</option>
                <option value="Proprietário">Proprietário</option>
                <option value="Morador e Proprietário">Morador e Proprietário</option>
                <option value="Inquilino">Inquilino</option>
              </select>
            </div>

            <div className="lg:col-span-1">
              <label className="text-[10px] font-bold text-slate-700 uppercase block mb-1">Vaga</label>
              <input
                type="text"
                placeholder="G1-12"
                value={vagaGaragem}
                onChange={(e) => setVagaGaragem(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-mono text-slate-900 outline-hidden focus:ring-2 focus:ring-[#2d5a32]"
              />
            </div>

            <div className="lg:col-span-1">
              <button
                type="submit"
                className="w-full bg-[#1c3220] hover:bg-[#2d5a32] text-white font-bold py-2 px-3 rounded-xl text-xs flex items-center justify-center gap-1 cursor-pointer transition shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Salvar</span>
              </button>
            </div>
          </form>
        )}

        {/* Estado Vazio Estilizado (Dropzone Visual + Desenho do Formato da Planilha) */}
        {moradoresFiltrados.length === 0 ? (
          <div className="border-2 border-dashed border-[#b8cfb5] hover:border-[#2d5a32] rounded-3xl p-6 sm:p-8 text-center bg-white transition-colors space-y-6">
            <div>
              <div className="w-12 h-12 rounded-2xl bg-[#e8f0e6] text-[#2d5a32] flex items-center justify-center mx-auto mb-3 shadow-2xs">
                <FileSpreadsheet className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-extrabold text-[#1c3220]">
                {moradoresAtuais.length === 0
                  ? `Nenhuma planilha importada para ${condominioAtual?.nome}`
                  : 'Nenhum morador encontrado para os filtros aplicados'}
              </h4>
              <p className="text-xs text-slate-500 max-w-lg mx-auto mt-1">
                Monte sua planilha `.xlsx` ou `.csv` seguindo exatamente a sequência de colunas ilustrada abaixo para importação automática correta:
              </p>
            </div>

            {/* Desenho Visual do Formato da Planilha Excel (Sequência de Colunas A → G) */}
            {moradoresAtuais.length === 0 && (
              <div className="max-w-4xl mx-auto text-left bg-[#f4f7f2] p-3.5 sm:p-4 rounded-2xl border border-[#cdddc9] shadow-inner space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <span className="text-[11px] font-black uppercase tracking-wider text-[#1c3220] flex items-center gap-1.5">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#2d5a32]" />
                    <span>Modelo Visual da Planilha (Sequência Obrigatória das Colunas)</span>
                  </span>
                  <span className="text-[10px] font-bold text-[#2d5a32] bg-white px-2.5 py-0.5 rounded-full border border-[#cdddc9]">
                    Formatos aceitos: .xlsx • .xls • .csv
                  </span>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white shadow-2xs">
                  <table className="w-full text-[11px] border-collapse font-sans">
                    <thead>
                      {/* Letras das colunas estilo Excel */}
                      <tr className="bg-slate-100 text-slate-500 text-[10px] font-mono text-center border-b border-slate-300">
                        <th className="w-8 py-1 border-r border-slate-300 bg-slate-200/70"></th>
                        <th className="py-1 px-2 border-r border-slate-300">A</th>
                        <th className="py-1 px-2 border-r border-slate-300">B</th>
                        <th className="py-1 px-2 border-r border-slate-300">C</th>
                        <th className="py-1 px-2 border-r border-slate-300">D</th>
                        <th className="py-1 px-2 border-r border-slate-300">E</th>
                        <th className="py-1 px-2 border-r border-slate-300">F</th>
                        <th className="py-1 px-2">G</th>
                      </tr>
                      {/* Linha 1: Cabeçalhos da Planilha */}
                      <tr className="bg-[#1c3220] text-white font-bold border-b border-[#2d5a32]">
                        <td className="py-2 text-center font-mono text-[10px] bg-slate-200 text-slate-600 border-r border-slate-300">1</td>
                        <td className="py-2 px-2.5 border-r border-emerald-800/70 whitespace-nowrap">Unidades</td>
                        <td className="py-2 px-2.5 border-r border-emerald-800/70 whitespace-nowrap">Nome</td>
                        <td className="py-2 px-2.5 border-r border-emerald-800/70 whitespace-nowrap">Email</td>
                        <td className="py-2 px-2.5 border-r border-emerald-800/70 whitespace-nowrap">Telefone</td>
                        <td className="py-2 px-2.5 border-r border-emerald-800/70 whitespace-nowrap">Telefone Celular</td>
                        <td className="py-2 px-2.5 border-r border-emerald-800/70 whitespace-nowrap">Documento</td>
                        <td className="py-2 px-2.5 whitespace-nowrap">vaga garagem</td>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-slate-600">
                      <tr className="bg-white">
                        <td className="py-1.5 text-center font-mono text-[10px] bg-slate-100 text-slate-500 border-r border-slate-300">2</td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 font-bold text-slate-800 whitespace-nowrap">101 (Proprietário)</td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 whitespace-nowrap">Maria Oliveira</td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 whitespace-nowrap">maria@email.com</td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 font-mono whitespace-nowrap">4133330001</td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 font-mono whitespace-nowrap">5541999990001</td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 font-mono whitespace-nowrap">000.000.000-00</td>
                        <td className="py-1.5 px-2.5 font-mono whitespace-nowrap">G1-01</td>
                      </tr>
                      <tr className="bg-[#f9fbf8]">
                        <td className="py-1.5 text-center font-mono text-[10px] bg-slate-100 text-slate-500 border-r border-slate-300">3</td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 font-bold text-slate-800 whitespace-nowrap">102 (Inquilino)</td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 whitespace-nowrap">João Santos</td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 whitespace-nowrap">joao@email.com</td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 font-mono whitespace-nowrap">—</td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 font-mono whitespace-nowrap">5541999990002</td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 font-mono whitespace-nowrap">000.000.000-00</td>
                        <td className="py-1.5 px-2.5 font-mono whitespace-nowrap">G1-02</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <p className="text-[10px] text-slate-500 px-1">
                  <strong>Coluna Unidades (Bloco & Unidade):</strong> informe a unidade (com ou sem Bloco) e o vínculo entre parênteses — ex.: <em>101 (Proprietário)</em> ou <em>Bloco A - 101 (Inquilino)</em>. Proprietários com <strong>mais de uma unidade</strong> na mesma célula (ex.: <em>Bloco A - 101 (Proprietário), Bloco A - 102 (Proprietário)</em> ou <em>101, 102 (Proprietário)</em>) são separados automaticamente sem erro de leitura.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowPasteBox((prev) => !prev)}
                className="px-4 py-2.5 bg-[#1c3220] hover:bg-[#2d5a32] text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xs transition"
              >
                <ClipboardPaste className="w-4 h-4 text-amber-300" />
                <span>Colar do Google Planilhas (Ctrl+C + Ctrl+V)</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2.5 bg-[#2d5a32] hover:bg-[#1c3220] text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xs transition"
              >
                <Upload className="w-4 h-4" />
                <span>Selecionar Planilha Excel (.xlsx / .csv)</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadModeloExcel}
                className="px-4 py-2.5 bg-[#e8f0e6] hover:bg-[#d7e6d4] text-[#1c3220] border border-[#2d5a32]/25 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
              >
                <Download className="w-4 h-4 text-[#2d5a32]" />
                <span>Baixar Modelo Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(true)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
              >
                <Plus className="w-4 h-4" />
                <span>Cadastrar Manualmente</span>
              </button>
            </div>

            {/* Caixa Expansível para Colar (Ctrl+C + Ctrl+V) do Google Planilhas */}
            {showPasteBox && (
              <form
                onSubmit={handleImportarTextoColado}
                className="max-w-4xl mx-auto text-left bg-[#f4f7f2] border-2 border-[#2d5a32] rounded-2xl p-4 space-y-3 shadow-md"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#1c3220] flex items-center gap-1.5">
                    <ClipboardPaste className="w-4 h-4 text-[#2d5a32]" />
                    <span>Colar Linhas do Google Planilhas / Excel (Ctrl+C + Ctrl+V)</span>
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500">
                    Ordem: Unidades | Nome | Email | Telefone | Telefone Celular | Documento | vaga garagem
                  </span>
                </div>
                <textarea
                  rows={5}
                  required
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={`Selecione as células no Google Planilhas, pressione Ctrl+C e cole aqui com Ctrl+V:\n101 (Proprietário)\tMaria Oliveira\tmaria@email.com\t4133330001\t5541999990001\t000.000.000-00\tG1-01\n102 (Inquilino)\tJoão Santos\tjoao@email.com\t\t5541999990002\t000.000.000-00\tG1-02`}
                  className="w-full bg-white border border-slate-300 rounded-xl p-3 text-xs font-mono text-slate-800 focus:ring-2 focus:ring-[#2d5a32] outline-hidden"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPasteBox(false)}
                    className="px-3.5 py-2 border border-slate-300 bg-white rounded-xl text-xs font-bold text-slate-600 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#2d5a32] hover:bg-[#1c3220] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Processar e Importar Linhas Coladas</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : viewMode === 'table' ? (
          /* Visualização 1: Tabela Moderna Elegante */
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="max-h-[420px] overflow-y-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-[#1c3220] text-emerald-100 font-bold text-[10px] uppercase tracking-wider sticky top-0 z-10">
                  <tr>
                    <th className="py-3.5 px-4 border-b border-[#2d5a32]">Bloco & Unidade</th>
                    <th className="py-3.5 px-4 border-b border-[#2d5a32]">Morador / Responsável</th>
                    <th className="py-3.5 px-4 border-b border-[#2d5a32]">Perfil / Vínculo</th>
                    <th className="py-3.5 px-4 border-b border-[#2d5a32] text-center">Acesso Síndico</th>
                    <th className="py-3.5 px-4 border-b border-[#2d5a32]">Contato Rápido (WhatsApp & E-mail)</th>
                    <th className="py-3.5 px-4 border-b border-[#2d5a32]">Vaga de Garagem</th>
                    <th className="py-3.5 px-4 border-b border-[#2d5a32] text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {moradoresFiltrados.map((m) => (
                    <tr key={m.id} className="hover:bg-[#f4f8f3] transition-colors group">
                      {/* Bloco & Unidade */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <div className="px-2.5 py-1.5 rounded-xl bg-[#f2f5f1] border border-slate-200 text-center min-w-[64px]">
                            <span className="block text-[9px] font-bold uppercase text-slate-400 leading-none">
                              {m.bloco}
                            </span>
                            <span className="text-sm font-black text-[#1c3220] font-mono">
                              {m.unidade}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Morador com Avatar de Iniciais */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-linear-to-br from-[#2d5a32] to-[#1c3220] text-white font-bold text-[11px] flex items-center justify-center shrink-0 shadow-2xs">
                            {getIniciais(m.nomeMorador)}
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 block text-xs">
                              {m.nomeMorador}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {condominioAtual?.nome}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Especificidade Badge */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                            m.especificidade === 'Proprietário'
                              ? 'bg-amber-50 text-amber-900 border-amber-200'
                              : m.especificidade === 'Morador e Proprietário'
                              ? 'bg-emerald-50 text-[#1c3220] border-emerald-200'
                              : m.especificidade === 'Inquilino'
                              ? 'bg-purple-50 text-purple-900 border-purple-200'
                              : 'bg-blue-50 text-blue-900 border-blue-200'
                          }`}
                        >
                          <UserCheck className="w-3 h-3 opacity-75" />
                          {m.especificidade}
                        </span>
                      </td>

                      {/* Botão Apontar Síndico Oficial */}
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleDefinirComoSindico(m)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition cursor-pointer border shadow-2xs ${
                            m.isSindico
                              ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 border-amber-500 ring-2 ring-amber-300/60'
                              : 'bg-slate-100 hover:bg-amber-50 text-slate-600 hover:text-amber-900 border-slate-200 hover:border-amber-300'
                          }`}
                          title={
                            m.isSindico
                              ? 'Este cadastro é o Síndico Oficial autorizado a logar na página de Síndico. Clique para remover.'
                              : 'Clique para apontar este cadastro como o único Síndico autorizado a logar na página de Síndico'
                          }
                        >
                          <Crown className={`w-3.5 h-3.5 ${m.isSindico ? 'text-slate-950 fill-slate-950' : 'text-slate-400'}`} />
                          <span>{m.isSindico ? '★ Síndico Oficial' : 'Apontar Síndico'}</span>
                        </button>
                      </td>

                      {/* Contatos (Pills Clicáveis) */}
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {m.whatsapp ? (
                            <a
                              href={`https://wa.me/${m.whatsapp.replace(/\D/g, '')}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#2d5a32] border border-emerald-200/80 font-mono text-[11px] font-bold transition"
                              title="Chamar no WhatsApp"
                            >
                              <Phone className="w-3 h-3" />
                              <span>{m.whatsapp}</span>
                            </a>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">Sem telefone</span>
                          )}

                          {m.email && (
                            <a
                              href={`mailto:${m.email}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-mono text-[11px] transition"
                              title="Enviar E-mail"
                            >
                              <Mail className="w-3 h-3 text-slate-500" />
                              <span className="max-w-[160px] truncate">{m.email}</span>
                            </a>
                          )}
                        </div>
                      </td>

                      {/* Vaga de Garagem */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        {m.vagaGaragem ? (
                          <span className="inline-flex items-center gap-1.5 bg-[#f2f5f1] text-[#1c3220] px-3 py-1 rounded-xl border border-slate-300 font-mono font-bold text-xs shadow-2xs">
                            <Car className="w-3.5 h-3.5 text-[#2d5a32]" />
                            <span>{m.vagaGaragem}</span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>

                      {/* Ações */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleRemoverMorador(m.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-xl hover:bg-rose-50 cursor-pointer transition"
                          title="Excluir unidade da lista"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* Visualização 2: Cards Modernos de Unidades */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 max-h-[460px] overflow-y-auto pr-1">
            {moradoresFiltrados.map((m) => (
              <div
                key={m.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs hover:shadow-md hover:border-[#2d5a32]/40 transition flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-2xl bg-[#1c3220] text-white flex flex-col items-center justify-center font-mono shrink-0">
                      <span className="text-[8px] uppercase text-emerald-300 font-bold leading-none">
                        {m.bloco.replace('Bloco ', 'BL ')}
                      </span>
                      <span className="text-xs font-black leading-tight">{m.unidade}</span>
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-xs leading-snug">
                        {m.nomeMorador}
                      </h4>
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                          m.especificidade === 'Proprietário'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : m.especificidade === 'Morador e Proprietário'
                            ? 'bg-emerald-50 text-[#2d5a32] border-emerald-200'
                            : 'bg-blue-50 text-blue-800 border-blue-200'
                        }`}
                      >
                        {m.especificidade}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleDefinirComoSindico(m)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold flex items-center gap-1 cursor-pointer transition border ${
                        m.isSindico
                          ? 'bg-amber-400 text-slate-950 border-amber-500'
                          : 'bg-slate-100 hover:bg-amber-50 text-slate-600 hover:text-amber-900 border-slate-200'
                      }`}
                      title="Apontar como Síndico Oficial"
                    >
                      <Crown className="w-3 h-3" />
                      <span>{m.isSindico ? '★ Síndico' : 'Apontar Síndico'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoverMorador(m.id)}
                      className="text-slate-300 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 cursor-pointer"
                      title="Remover"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-100 text-[11px]">
                  <div className="flex items-center justify-between text-slate-600">
                    <span className="flex items-center gap-1.5 text-slate-400">
                      <Phone className="w-3 h-3" /> WhatsApp:
                    </span>
                    {m.whatsapp ? (
                      <a
                        href={`https://wa.me/${m.whatsapp.replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono font-bold text-[#2d5a32] hover:underline"
                      >
                        {m.whatsapp}
                      </a>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-slate-600">
                    <span className="flex items-center gap-1.5 text-slate-400">
                      <Mail className="w-3 h-3" /> E-mail:
                    </span>
                    <span className="font-mono text-slate-700 truncate max-w-[160px]">
                      {m.email || '—'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-slate-600 pt-1">
                    <span className="flex items-center gap-1.5 text-slate-400">
                      <Car className="w-3 h-3" /> Vaga Garagem:
                    </span>
                    {m.vagaGaragem ? (
                      <span className="px-2 py-0.5 rounded-md bg-[#f2f5f1] border border-slate-200 font-mono font-bold text-[#1c3220] text-[10px]">
                        {m.vagaGaragem}
                      </span>
                    ) : (
                      <span className="text-slate-400">Sem vaga</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Rodapé Informativo da Tabela */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
          <span>
            Exibindo <strong>{moradoresFiltrados.length}</strong> de <strong>{moradoresAtuais.length}</strong> registros vinculados a{' '}
            <strong className="text-[#1c3220]">{condominioAtual?.nome}</strong>
          </span>
          <span className="text-slate-400">
            Colunas aceitas no Excel: Unidades (ex.: 101 (Proprietário)), Nome, Email, Telefone, Telefone Celular, Documento e vaga garagem
          </span>
        </div>
      </div>
    </div>
  );
};
