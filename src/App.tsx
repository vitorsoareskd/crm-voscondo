import React, { useState, useEffect } from 'react';
import {
  CONDOMINIOS_INICIAIS,
  SERVICOS_EXTRAS_INICIAIS,
  INADIMPLENTES_INICIAIS,
  TAREFAS_GANTT_INICIAIS,
  TAREFAS_EQUIPE_INICIAIS,
  FORNECEDORES_INICIAIS,
  PORQUINHOS_INICIAIS,
  TRANSACOES_EXTRATO_INICIAIS,
  PROJECAO_ITEMS_INICIAIS,
  RELATORIOS_ORCAMENTO_INICIAIS
} from './data/initialData';
import {
  loadFromStorage,
  saveToStorage,
  STORAGE_KEYS,
  clearAllAppData,
  resetAllToInitialData
} from './utils/storage';
import {
  subscribeToCollection,
  saveCollectionToFirestore,
  clearFirestoreCollection,
  deleteDocumentFromFirestore,
  setBulkFirestoreSyncEnabled
} from './lib/firebase';
import { Condominio, ServicoExtra, Inadimplente, TarefaGantt, TarefaEquipe, Fornecedor, Porquinho, TransacaoExtrato, ProjecaoItem, UserProfile, UserRole } from './types';
import { Header } from './components/Header';
import { CRMModule } from './components/crm/CRMModule';
import { ERPModule } from './components/erp/ERPModule';
import { TreasuryModule } from './components/vostreasury/TreasuryModule';
import { LoginScreen, MOCK_PROFILES } from './components/auth/LoginScreen';

export default function App() {
  // Authentication State - Always require lock screen on initial app load / page link visit
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<UserProfile>(MOCK_PROFILES.vos_adm);
  const [authenticatedRole, setAuthenticatedRole] = useState<UserRole | null>(null);

  // Clear any old persisted auth token from localStorage to guarantee lock screen on fresh access
  const [isDirectBotMode] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('bot') === '1' || window.location.hash === '#bot';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    localStorage.removeItem('vos_authenticated');
  }, []);

  // Navigation
  const [activeTab, setActiveTab] = useState<'crm' | 'erp' | 'treasury'>('crm');
  const [subTab, setSubTab] = useState<string>('orcamentos');

  const handleLoginSuccess = (user: UserProfile) => {
    setCurrentUser(user);
    setAuthenticatedRole(user.role);
    setBulkFirestoreSyncEnabled(user.role === 'vos_adm');
    setIsAuthenticated(true);
    if (user.role === 'morador') {
      setActiveTab('erp');
      setSubTab(isDirectBotMode ? 'chatbot' : 'vagas');
    } else if (user.role === 'sindico') {
      setActiveTab('erp');
      setSubTab('chatbot');
    } else {
      setActiveTab('crm');
      setSubTab(isDirectBotMode ? 'chatbot' : 'orcamentos');
      if (isDirectBotMode) setActiveTab('erp');
    }
  };

  const handleSwitchRole = (role: UserRole) => {
    // Somente quem autenticou originalmente como VOS Adm pode simular outros perfis
    if (authenticatedRole !== 'vos_adm') return;
    const newProfile = MOCK_PROFILES[role];
    setCurrentUser(newProfile);
    setBulkFirestoreSyncEnabled(role === 'vos_adm');
    if (role === 'morador') {
      setActiveTab('erp');
      setSubTab('vagas');
    } else if (role === 'sindico') {
      setActiveTab('erp');
      if (!['chatbot', 'vagas', 'fornecedores'].includes(subTab)) {
        setSubTab('chatbot');
      }
    }
  };

  // Shared Central State with LocalStorage Persistence & Firestore Sync
  const [condominios, setCondominios] = useState<Condominio[]>(() =>
    loadFromStorage(STORAGE_KEYS.CONDOMINIOS, CONDOMINIOS_INICIAIS)
  );
  const [servicosExtras, setServicosExtras] = useState<ServicoExtra[]>(() =>
    loadFromStorage(STORAGE_KEYS.SERVICOS_EXTRAS, SERVICOS_EXTRAS_INICIAIS)
  );
  const [inadimplentes, setInadimplentes] = useState<Inadimplente[]>(() =>
    loadFromStorage(STORAGE_KEYS.INADIMPLENTES, INADIMPLENTES_INICIAIS)
  );
  const [tarefasGantt, setTarefasGantt] = useState<TarefaGantt[]>(() =>
    loadFromStorage(STORAGE_KEYS.TAREFAS_GANTT, TAREFAS_GANTT_INICIAIS)
  );
  const [tarefasEquipe, setTarefasEquipe] = useState<TarefaEquipe[]>(() =>
    loadFromStorage(STORAGE_KEYS.TAREFAS_EQUIPE, TAREFAS_EQUIPE_INICIAIS)
  );
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>(() =>
    loadFromStorage(STORAGE_KEYS.FORNECEDORES, FORNECEDORES_INICIAIS)
  );
  const [porquinhos, setPorquinhos] = useState<Porquinho[]>(() =>
    loadFromStorage(STORAGE_KEYS.PORQUINHOS, PORQUINHOS_INICIAIS)
  );
  const [transacoesExtrato, setTransacoesExtrato] = useState<TransacaoExtrato[]>(() =>
    loadFromStorage(STORAGE_KEYS.TRANSACOES_EXTRATO, TRANSACOES_EXTRATO_INICIAIS)
  );
  const [projecaoItems, setProjecaoItems] = useState<ProjecaoItem[]>(() =>
    loadFromStorage(STORAGE_KEYS.PROJECAO_ITEMS, PROJECAO_ITEMS_INICIAIS)
  );

  // One-time migration: import real SQLite database records and purge any fictional/mock records
  useEffect(() => {
    const isRealDataMigrated = localStorage.getItem('vos_real_db_imported_v5') === 'true';
    if (!isRealDataMigrated) {
      localStorage.removeItem('vos_data_cleared');
      // Purge fictional module caches in localStorage
      localStorage.setItem('vos_b2b_leads', JSON.stringify([]));
      localStorage.setItem('vos_vistorias_entrada', JSON.stringify([]));
      localStorage.setItem('vos_health_score', JSON.stringify([]));
      localStorage.setItem('vos_chamados_bot', JSON.stringify([]));
      localStorage.setItem('vos_vagas_estacionamento', JSON.stringify([]));
      localStorage.setItem('vos_saude_rendimentos', JSON.stringify([]));
      localStorage.setItem('vos_saude_gastos', JSON.stringify([]));
      localStorage.setItem('vos_eventos_agenda_contratos', JSON.stringify([]));
      localStorage.setItem(STORAGE_KEYS.TRANSACOES_EXTRATO, JSON.stringify([]));

      // Remove fictional COND-100 ('VOS CONDO') from Firestore and keep only real condominiums
      setCondominios((prev) => {
        const filtrados = prev.filter((c) => c.id !== 'COND-100');
        return filtrados.length > 0 ? filtrados : CONDOMINIOS_INICIAIS;
      });
      setTransacoesExtrato([]);

      deleteDocumentFromFirestore('condominios', 'COND-100').catch(() => {});
      clearFirestoreCollection('saudeRendimentos').catch(() => {});
      clearFirestoreCollection('saudeGastos').catch(() => {});
      clearFirestoreCollection('transacoesExtrato').catch(() => {});

      localStorage.setItem('vos_real_db_imported_v5', 'true');
    }
  }, []);

  // Firestore Subscriptions & Real-Time Sync
  useEffect(() => {
    const unsubCondominios = subscribeToCollection<Condominio>(
      'condominios',
      (data) => setCondominios(data.filter((c) => c.id !== 'COND-100')),
      CONDOMINIOS_INICIAIS
    );
    const unsubServicos = subscribeToCollection<ServicoExtra>('servicosExtras', (data) => setServicosExtras(data), SERVICOS_EXTRAS_INICIAIS);
    const unsubInadimplentes = subscribeToCollection<Inadimplente>('inadimplentes', (data) => setInadimplentes(data), INADIMPLENTES_INICIAIS);
    const unsubTarefasGantt = subscribeToCollection<TarefaGantt>('tarefasGantt', (data) => setTarefasGantt(data), TAREFAS_GANTT_INICIAIS);
    const unsubTarefasEquipe = subscribeToCollection<TarefaEquipe>('tarefasEquipe', (data) => setTarefasEquipe(data), TAREFAS_EQUIPE_INICIAIS);
    const unsubFornecedores = subscribeToCollection<Fornecedor>('fornecedores', (data) => setFornecedores(data), FORNECEDORES_INICIAIS);
    const unsubPorquinhos = subscribeToCollection<Porquinho>('porquinhos', (data) => setPorquinhos(data), PORQUINHOS_INICIAIS);
    const unsubTransacoes = subscribeToCollection<TransacaoExtrato>('transacoesExtrato', (data) => setTransacoesExtrato(data), TRANSACOES_EXTRATO_INICIAIS);
    const unsubProjecao = subscribeToCollection<ProjecaoItem>('projecaoItems', (data) => setProjecaoItems(data), PROJECAO_ITEMS_INICIAIS);

    return () => {
      unsubCondominios();
      unsubServicos();
      unsubInadimplentes();
      unsubTarefasGantt();
      unsubTarefasEquipe();
      unsubFornecedores();
      unsubPorquinhos();
      unsubTransacoes();
      unsubProjecao();
    };
  }, []);

  // Sync state changes to LocalStorage and direct to Cloud Firestore
  useEffect(() => {
    saveToStorage(STORAGE_KEYS.CONDOMINIOS, condominios);
    saveCollectionToFirestore('condominios', condominios);
  }, [condominios]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.SERVICOS_EXTRAS, servicosExtras);
    saveCollectionToFirestore('servicosExtras', servicosExtras);
  }, [servicosExtras]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.INADIMPLENTES, inadimplentes);
    saveCollectionToFirestore('inadimplentes', inadimplentes);
  }, [inadimplentes]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.TAREFAS_GANTT, tarefasGantt);
    saveCollectionToFirestore('tarefasGantt', tarefasGantt);
  }, [tarefasGantt]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.TAREFAS_EQUIPE, tarefasEquipe);
    saveCollectionToFirestore('tarefasEquipe', tarefasEquipe);
  }, [tarefasEquipe]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.FORNECEDORES, fornecedores);
    saveCollectionToFirestore('fornecedores', fornecedores);
  }, [fornecedores]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.PORQUINHOS, porquinhos);
    saveCollectionToFirestore('porquinhos', porquinhos);
  }, [porquinhos]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.TRANSACOES_EXTRATO, transacoesExtrato);
    saveCollectionToFirestore('transacoesExtrato', transacoesExtrato);
  }, [transacoesExtrato]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.PROJECAO_ITEMS, projecaoItems);
    saveCollectionToFirestore('projecaoItems', projecaoItems);
  }, [projecaoItems]);

  const handleLogout = () => {
    localStorage.removeItem('vos_authenticated');
    localStorage.removeItem('vos_user_email');
    sessionStorage.removeItem('vos_user_email');
    setBulkFirestoreSyncEnabled(false);
    setIsAuthenticated(false);
  };

  const handleClearData = async () => {
    clearAllAppData();
    setCondominios([]);
    setServicosExtras([]);
    setInadimplentes([]);
    setTarefasGantt([]);
    setTarefasEquipe([]);
    setFornecedores([]);
    setPorquinhos([]);
    setTransacoesExtrato([]);
    setProjecaoItems([]);

    await Promise.all([
      clearFirestoreCollection('condominios'),
      clearFirestoreCollection('servicosExtras'),
      clearFirestoreCollection('inadimplentes'),
      clearFirestoreCollection('tarefasGantt'),
      clearFirestoreCollection('tarefasEquipe'),
      clearFirestoreCollection('fornecedores'),
      clearFirestoreCollection('porquinhos'),
      clearFirestoreCollection('transacoesExtrato'),
      clearFirestoreCollection('projecaoItems'),
      clearFirestoreCollection('b2bLeads'),
      clearFirestoreCollection('anotacoesCrm'),
      clearFirestoreCollection('contratos'),
      clearFirestoreCollection('eventosAgendaContratos'),
      clearFirestoreCollection('servicosPrestados'),
      clearFirestoreCollection('chamadosBot'),
      clearFirestoreCollection('vagasEstacionamento'),
      clearFirestoreCollection('complianceLaudos'),
      clearFirestoreCollection('nfesEmitidas'),
      clearFirestoreCollection('saudeRendimentos'),
      clearFirestoreCollection('saudeGastos'),
    ]);
  };

  const handleResetData = async () => {
    resetAllToInitialData();
    setCondominios(CONDOMINIOS_INICIAIS);
    setServicosExtras(SERVICOS_EXTRAS_INICIAIS);
    setInadimplentes(INADIMPLENTES_INICIAIS);
    setTarefasGantt(TAREFAS_GANTT_INICIAIS);
    setTarefasEquipe(TAREFAS_EQUIPE_INICIAIS);
    setFornecedores(FORNECEDORES_INICIAIS);
    setPorquinhos(PORQUINHOS_INICIAIS);
    setTransacoesExtrato(TRANSACOES_EXTRATO_INICIAIS);
    setProjecaoItems(PROJECAO_ITEMS_INICIAIS);

    await Promise.all([
      saveCollectionToFirestore('condominios', CONDOMINIOS_INICIAIS),
      saveCollectionToFirestore('servicosExtras', SERVICOS_EXTRAS_INICIAIS),
      saveCollectionToFirestore('inadimplentes', INADIMPLENTES_INICIAIS),
      saveCollectionToFirestore('tarefasGantt', TAREFAS_GANTT_INICIAIS),
      saveCollectionToFirestore('tarefasEquipe', TAREFAS_EQUIPE_INICIAIS),
      saveCollectionToFirestore('fornecedores', FORNECEDORES_INICIAIS),
      saveCollectionToFirestore('porquinhos', PORQUINHOS_INICIAIS),
      saveCollectionToFirestore('transacoesExtrato', TRANSACOES_EXTRATO_INICIAIS),
      saveCollectionToFirestore('projecaoItems', PROJECAO_ITEMS_INICIAIS),
      saveCollectionToFirestore('relatoriosOrcamento', RELATORIOS_ORCAMENTO_INICIAIS),
    ]);
  };

  // Render Lock Screen if not authenticated
  if (!isAuthenticated) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} condominios={condominios} />;
  }

  // Isolamento estrito de condomínio para Síndico e Morador (impede que dados de condomínios diferentes se misturem)
  const condominiosVisiveis =
    currentUser.role === 'vos_adm'
      ? condominios
      : condominios
          .filter(
            (c) =>
              c.id === currentUser.condominioId ||
              (currentUser.condominioNome &&
                c.nome.toLowerCase().trim() === currentUser.condominioNome.toLowerCase().trim())
          )
          .map((c) => ({
            ...c,
            senhaBanco: undefined
          }));

  return (
    <Header
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      subTab={subTab}
      setSubTab={setSubTab}
      currentUser={currentUser}
      onSwitchRole={!isDirectBotMode && authenticatedRole === 'vos_adm' ? handleSwitchRole : undefined}
      onLogout={handleLogout}
      onClearData={handleClearData}
      onResetData={handleResetData}
    >
      {/* Main Content Area */}
      <main className="flex-1 pb-24 md:pb-16 min-w-0">
        {activeTab === 'crm' && currentUser.role === 'vos_adm' && (
          <CRMModule
            condominios={condominios}
            setCondominios={setCondominios}
            servicosExtras={servicosExtras}
            setServicosExtras={setServicosExtras}
            subTab={subTab}
            setSubTab={setSubTab}
          />
        )}

        {activeTab === 'erp' && (
          <ERPModule
            condominios={condominiosVisiveis}
            setCondominios={setCondominios}
            inadimplentes={inadimplentes}
            setInadimplentes={setInadimplentes}
            tarefasGantt={tarefasGantt}
            setTarefasGantt={setTarefasGantt}
            tarefasEquipe={tarefasEquipe}
            setTarefasEquipe={setTarefasEquipe}
            fornecedores={fornecedores}
            setFornecedores={setFornecedores}
            subTab={subTab}
            currentUser={currentUser}
          />
        )}

        {activeTab === 'treasury' && currentUser.role === 'vos_adm' && (
          <TreasuryModule
            fornecedores={fornecedores}
            setFornecedores={setFornecedores}
            porquinhos={porquinhos}
            setPorquinhos={setPorquinhos}
            condominios={condominios}
            inadimplentes={inadimplentes}
            setInadimplentes={setInadimplentes}
            transacoesExtrato={transacoesExtrato}
            setTransacoesExtrato={setTransacoesExtrato}
            projecaoItems={projecaoItems}
            setProjecaoItems={setProjecaoItems}
            subTab={subTab}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="bg-[#142618] text-emerald-200/80 text-xs pt-4 pb-20 md:pb-4 border-t border-[#244528] print:hidden">
        <div className="max-w-7xl mx-auto px-4 text-center flex flex-col sm:flex-row items-center justify-between gap-2">
          <p className="font-medium">
            © 2026 <strong className="text-white">VOS CONDO ADMINISTRADORA LTDA</strong> • CNPJ 66.072.162/0001-43
          </p>
          <p className="text-[11px]">
            Curitiba/PR • Tel: (41) 93300-0513 • Sistema de Gestão Interna CRM & ERP
          </p>
        </div>
      </footer>
    </Header>
  );
}
