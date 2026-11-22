import React, { useState } from 'react';
import {
  Building2,
  Calculator,
  ShieldCheck,
  Layers,
  Cpu,
  LogOut,
  UserCheck,
  Trash2,
  RotateCcw,
  Database,
  Car,
  Bot,
  Kanban,
  ThumbsUp,
  BarChart3,
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  FileText,
  Users,
  Wallet,
  PieChart,
  Receipt,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';
import { VosLogo } from './VosLogo';
import { UserProfile, UserRole } from '../types';

interface HeaderProps {
  activeTab: 'crm' | 'erp' | 'treasury';
  setActiveTab: (tab: 'crm' | 'erp' | 'treasury') => void;
  subTab: string;
  setSubTab: (subTab: string) => void;
  currentUser?: UserProfile;
  onSwitchRole?: (role: UserRole) => void;
  onLogout?: () => void;
  onClearData?: () => void;
  onResetData?: () => void;
  children?: React.ReactNode;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  subTab,
  setSubTab,
  currentUser,
  onSwitchRole,
  onLogout,
  onClearData,
  onResetData,
  children
}) => {
  const [showDataModal, setShowDataModal] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const role = currentUser?.role || 'vos_adm';

  const handleSelectNav = (tab: 'crm' | 'erp' | 'treasury', nextSubTab: string) => {
    setActiveTab(tab);
    setSubTab(nextSubTab);
    setMobileMenuOpen(false);
  };

  const handleExecuteClear = async () => {
    if (window.confirm('Tem certeza que deseja zerar todos os dados de teste para usar o sistema em branco?')) {
      setIsProcessing(true);
      try {
        if (onClearData) await onClearData();
      } catch (e) {
        console.error(e);
      } finally {
        setIsProcessing(false);
        setShowDataModal(false);
      }
    }
  };

  const handleExecuteReset = async () => {
    if (window.confirm('Deseja recarregar os dados de exemplo do sistema no banco de dados?')) {
      setIsProcessing(true);
      try {
        if (onResetData) await onResetData();
      } catch (e) {
        console.error(e);
      } finally {
        setIsProcessing(false);
        setShowDataModal(false);
      }
    }
  };

  const isTreasuryMain = activeTab === 'treasury';

  const renderSidebarNav = () => (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4 text-xs" aria-label="Menu Lateral">
      {/* 1. VENDAS E ANOTAÇÕES (Somente VOS Adm) */}
      {role === 'vos_adm' && (
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => handleSelectNav('crm', 'orcamentos')}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-bold transition-all cursor-pointer ${
              activeTab === 'crm'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-emerald-100 hover:bg-[#244528] hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Calculator className="w-4 h-4 shrink-0" />
              <span>Vendas e Anotações</span>
            </span>
            {activeTab === 'crm' ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5 opacity-60" />}
          </button>

          {activeTab === 'crm' && (
            <div className="pl-3 space-y-1 pt-1 border-l-2 border-emerald-700/60 ml-3">
              <button
                type="button"
                onClick={() => handleSelectNav('crm', 'orcamentos')}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg font-semibold transition cursor-pointer text-left ${
                  subTab === 'orcamentos'
                    ? 'bg-[#2d5a32] text-white shadow-xs'
                    : 'text-emerald-200/80 hover:text-white hover:bg-[#1e3b23]'
                }`}
              >
                <Calculator className="w-3.5 h-3.5 shrink-0" />
                <span>Simulador e Notificações</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectNav('crm', 'funil_b2b')}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg font-semibold transition cursor-pointer text-left ${
                  subTab === 'funil_b2b'
                    ? 'bg-[#2d5a32] text-white shadow-xs'
                    : 'text-emerald-200/80 hover:text-white hover:bg-[#1e3b23]'
                }`}
              >
                <Kanban className="w-3.5 h-3.5 shrink-0" />
                <span>Controle de Clientes</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectNav('crm', 'extras')}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg font-semibold transition cursor-pointer text-left ${
                  subTab === 'extras'
                    ? 'bg-[#2d5a32] text-white shadow-xs'
                    : 'text-emerald-200/80 hover:text-white hover:bg-[#1e3b23]'
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>Tabela de Serviços Extras</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* 2. CONTROLE E OPERAÇÃO (Módulos filtrados estritamente por perfil RBAC) */}
      <div className="space-y-1">
        <button
          type="button"
          onClick={() =>
            handleSelectNav(
              'erp',
              role === 'morador' ? 'vagas' : role === 'sindico' ? 'chatbot' : 'cadastro'
            )
          }
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-bold transition-all cursor-pointer ${
            activeTab === 'erp'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-emerald-100 hover:bg-[#244528] hover:text-white'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Building2 className="w-4 h-4 shrink-0" />
            <span>{role === 'morador' ? 'Portal do Condômino' : 'Controle e Operação'}</span>
          </span>
          {activeTab === 'erp' ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5 opacity-60" />}
        </button>

        {activeTab === 'erp' && (
          <div className="pl-3 space-y-1 pt-1 border-l-2 border-emerald-700/60 ml-3">
            {/* Somente VOS Adm */}
            {role === 'vos_adm' && (
              <>
                <button
                  type="button"
                  onClick={() => handleSelectNav('erp', 'cadastro')}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg font-semibold transition cursor-pointer text-left ${
                    subTab === 'cadastro'
                      ? 'bg-[#2d5a32] text-white shadow-xs'
                      : 'text-emerald-200/80 hover:text-white hover:bg-[#1e3b23]'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Perfil de Clientes</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectNav('erp', 'indicadores')}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg font-semibold transition cursor-pointer text-left ${
                    subTab === 'indicadores' ||
                    subTab === 'cs_inadimplencia' ||
                    subTab === 'cs_sla' ||
                    subTab === 'cs_mandato' ||
                    subTab === 'gantt'
                      ? 'bg-[#2d5a32] text-white shadow-xs'
                      : 'text-emerald-200/80 hover:text-white hover:bg-[#1e3b23]'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                  <span>Indicadores do Condomínio</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectNav('erp', 'cs_nps')}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg font-semibold transition cursor-pointer text-left ${
                    subTab === 'cs_nps'
                      ? 'bg-[#2d5a32] text-white shadow-xs'
                      : 'text-emerald-200/80 hover:text-white hover:bg-[#1e3b23]'
                  }`}
                >
                  <ThumbsUp className="w-3.5 h-3.5 shrink-0" />
                  <span>PULSE VOS</span>
                </button>
              </>
            )}

            {/* Todos os perfis (VOS Adm, Síndico e Morador): Chatbot Síndico */}
            <button
              type="button"
              onClick={() => handleSelectNav('erp', 'chatbot')}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg font-semibold transition cursor-pointer text-left ${
                subTab === 'chatbot'
                  ? 'bg-[#2d5a32] text-white shadow-xs'
                  : 'text-emerald-200/80 hover:text-white hover:bg-[#1e3b23]'
              }`}
            >
              <Bot className="w-3.5 h-3.5 shrink-0" />
              <span>Chatbot Síndico</span>
            </button>

            {/* Todos os perfis (VOS Adm, Síndico e Morador): Vagas de Garagem */}
            <button
              type="button"
              onClick={() => handleSelectNav('erp', 'vagas')}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg font-semibold transition cursor-pointer text-left ${
                subTab === 'vagas'
                  ? 'bg-[#2d5a32] text-white shadow-xs'
                  : 'text-emerald-200/80 hover:text-white hover:bg-[#1e3b23]'
              }`}
            >
              <Car className="w-3.5 h-3.5 shrink-0" />
              <span>Vagas de Garagem</span>
            </button>

            {/* VOS Adm e Síndico: Fornecedores */}
            {(role === 'vos_adm' || role === 'sindico') && (
              <button
                type="button"
                onClick={() => handleSelectNav('erp', 'fornecedores')}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg font-semibold transition cursor-pointer text-left ${
                  subTab === 'fornecedores'
                    ? 'bg-[#2d5a32] text-white shadow-xs'
                    : 'text-emerald-200/80 hover:text-white hover:bg-[#1e3b23]'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>Fornecedores</span>
              </button>
            )}

            {/* Somente VOS Adm: Relatórios */}
            {role === 'vos_adm' && (
              <button
                type="button"
                onClick={() => handleSelectNav('erp', 'relatorios')}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg font-semibold transition cursor-pointer text-left ${
                  subTab === 'relatorios'
                    ? 'bg-[#2d5a32] text-white shadow-xs'
                    : 'text-emerald-200/80 hover:text-white hover:bg-[#1e3b23]'
                }`}
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>Relatórios</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* 3. SAÚDE VOS (Somente VOS Adm) */}
      {role === 'vos_adm' && (
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => handleSelectNav('treasury', 'saude')}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-bold transition-all cursor-pointer ${
              isTreasuryMain
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-emerald-100 hover:bg-[#244528] hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Saúde VOS</span>
            </span>
            {isTreasuryMain ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5 opacity-60" />}
          </button>

          {isTreasuryMain && (
            <div className="pl-3 space-y-1 pt-1 border-l-2 border-emerald-700/60 ml-3">
              <button
                type="button"
                onClick={() => handleSelectNav('treasury', 'saude')}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg font-semibold transition cursor-pointer text-left ${
                  subTab === 'saude'
                    ? 'bg-[#2d5a32] text-white shadow-xs'
                    : 'text-emerald-200/80 hover:text-white hover:bg-[#1e3b23]'
                }`}
              >
                <PieChart className="w-3.5 h-3.5 shrink-0" />
                <span>Projeção</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectNav('treasury', 'porquinhos')}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg font-semibold transition cursor-pointer text-left ${
                  subTab === 'porquinhos'
                    ? 'bg-[#2d5a32] text-white shadow-xs'
                    : 'text-emerald-200/80 hover:text-white hover:bg-[#1e3b23]'
                }`}
              >
                <Wallet className="w-3.5 h-3.5 shrink-0" />
                <span>Caixa & Porquinhos</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectNav('treasury', 'dashboard')}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg font-semibold transition cursor-pointer text-left ${
                  subTab === 'dashboard'
                    ? 'bg-[#2d5a32] text-white shadow-xs'
                    : 'text-emerald-200/80 hover:text-white hover:bg-[#1e3b23]'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                <span>Painel Rentabilidade</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectNav('treasury', 'extrato')}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg font-semibold transition cursor-pointer text-left ${
                  subTab === 'extrato'
                    ? 'bg-[#2d5a32] text-white shadow-xs'
                    : 'text-emerald-200/80 hover:text-white hover:bg-[#1e3b23]'
                }`}
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>Extrato Financeiro</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectNav('treasury', 'nfe')}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg font-semibold transition cursor-pointer text-left ${
                  subTab === 'nfe'
                    ? 'bg-[#2d5a32] text-white shadow-xs'
                    : 'text-emerald-200/80 hover:text-white hover:bg-[#1e3b23]'
                }`}
              >
                <Receipt className="w-3.5 h-3.5 shrink-0" />
                <span>NFe</span>
              </button>
            </div>
          )}
        </div>
      )}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-[#e9efe7] text-slate-900 font-sans selection:bg-[#2d5a32] selection:text-white">
      {/* SIDEBAR VERTICAL FIXA (EXPANSÍVEL / RECOLHÍVEL EM TELAS MD+) */}
      <aside
        className={`hidden md:flex md:flex-col shrink-0 bg-[#142618] text-white border-r border-[#244528] sticky top-0 h-screen print:hidden shadow-xl z-30 transition-all duration-200 overflow-hidden ${
          sidebarOpen ? 'md:w-60 lg:w-64' : 'md:w-0 border-r-0'
        }`}
      >
        <div className="p-4 border-b border-[#244528] bg-[#1c3220] min-w-[240px]">
          <VosLogo variant="header" onDarkBg={true} size="sm" />
        </div>
        <div className="flex-1 flex flex-col overflow-hidden min-w-[240px]">
          {renderSidebarNav()}
        </div>
      </aside>

      {/* DRAWER MOBILE (APENAS TELAS < 768px) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex print:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#142618] text-white h-full flex flex-col shadow-2xl z-10 border-r border-[#244528]">
            <div className="p-4 border-b border-[#244528] bg-[#1c3220] flex items-center justify-between">
              <VosLogo variant="header" onDarkBg={true} size="sm" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-emerald-200 hover:text-white hover:bg-[#244528] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarNav()}
          </aside>
        </div>
      )}

      {/* ÁREA PRINCIPAL (TOPBAR + CONTEÚDO) */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* TOPBAR ENXUTA */}
        <header className="bg-[#1c3220] text-white shadow-sm border-b border-[#2d5a32] sticky top-0 z-20 print:hidden">
          <div className="px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
            {/* Botão Menu Mobile + Botão Expandir/Recolher Desktop */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="md:hidden p-2 rounded-xl bg-[#142618] border border-[#2d5a32] text-emerald-200 hover:text-white cursor-pointer"
                aria-label="Abrir menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setSidebarOpen((prev) => !prev)}
                className="hidden md:flex items-center justify-center p-2 rounded-xl bg-[#142618] hover:bg-[#244528] border border-[#2d5a32] text-emerald-200 hover:text-white transition cursor-pointer"
                title={sidebarOpen ? 'Recolher menu lateral' : 'Expandir menu lateral'}
                aria-label={sidebarOpen ? 'Recolher menu lateral' : 'Expandir menu lateral'}
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="md:hidden">
                <VosLogo variant="header" onDarkBg={true} size="sm" />
              </div>
              <div className="hidden md:block text-xs text-emerald-200/90 font-semibold">
                VOS CONDO • Sistema de Gestão
              </div>
            </div>

            {/* Right Section: Role Switcher + Dados & Banco + User / Logout */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              {onSwitchRole && (
                <div className="flex items-center bg-[#142618] border border-[#2d5a32] p-1 rounded-xl text-[11px]">
                  <button
                    type="button"
                    onClick={() => onSwitchRole('vos_adm')}
                    className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                      role === 'vos_adm' ? 'bg-amber-500 text-slate-950' : 'text-emerald-200 hover:text-white'
                    }`}
                  >
                    VOS Adm
                  </button>
                  <button
                    type="button"
                    onClick={() => onSwitchRole('sindico')}
                    className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                      role === 'sindico' ? 'bg-amber-500 text-slate-950' : 'text-emerald-200 hover:text-white'
                    }`}
                  >
                    Síndico
                  </button>
                  <button
                    type="button"
                    onClick={() => onSwitchRole('morador')}
                    className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                      role === 'morador' ? 'bg-amber-500 text-slate-950' : 'text-emerald-200 hover:text-white'
                    }`}
                  >
                    Morador
                  </button>
                </div>
              )}

              {role === 'vos_adm' && (
                <button
                  onClick={() => setShowDataModal(true)}
                  className="px-3 py-1.5 bg-[#142618] hover:bg-[#203c26] text-emerald-200 border border-[#2d5a32] rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                  title="Gerenciar Dados do Sistema"
                >
                  <Database className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="hidden sm:inline">Dados & Banco</span>
                </button>
              )}

              <div className="flex items-center gap-2.5 bg-[#142618] border border-[#2d5a32] px-3 py-1.5 rounded-xl">
                <div className="flex items-center gap-2">
                  <span className="p-1 bg-emerald-950 text-amber-400 rounded-lg">
                    <UserCheck className="w-4 h-4" />
                  </span>
                  <div className="text-left hidden sm:block">
                    <span className="block text-[10px] text-amber-400 font-bold uppercase tracking-wider">
                      {role === 'vos_adm' ? 'Perfil: VOS Adm' : role === 'sindico' ? 'Perfil: Síndico' : 'Perfil: Morador'}
                    </span>
                    <span className="text-xs font-semibold text-white">
                      {currentUser?.nome || 'adm@voscondo.com'}
                    </span>
                  </div>
                </div>
                {onLogout && (
                  <button
                    onClick={onLogout}
                    className="px-2.5 py-1 bg-emerald-950 hover:bg-rose-950/80 text-emerald-300 hover:text-rose-200 border border-emerald-800/60 hover:border-rose-700/60 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                    title="Sair e Bloquear Tela"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Bloquear</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* CONTEÚDO PRINCIPAL E FOOTER */}
        {children}
      </div>

      {/* Modal de Gerenciamento de Banco de Dados e Limpeza */}
      {showDataModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 text-slate-800 shadow-2xl border border-slate-200 animate-in fade-in zoom-in duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2.5">
                <span className="p-2 bg-emerald-100 text-emerald-800 rounded-xl">
                  <Database className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-bold text-slate-900 text-lg">Gerenciador de Dados</h3>
                  <p className="text-xs text-slate-500">Nuvem Firestore (Firebase) e Backup Local</p>
                </div>
              </div>
              <button
                onClick={() => !isProcessing && setShowDataModal(false)}
                disabled={isProcessing}
                className="text-slate-400 hover:text-slate-600 font-bold p-1 rounded-lg text-lg cursor-pointer disabled:opacity-50"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Suas alterações no CRM, ERP e Saúde VOS são <strong>sincronizadas automaticamente</strong> no Firebase Cloud Firestore e salvas no seu navegador. Você pode limpar a base de dados de teste ou restaurar os dados de demonstração.
              </p>

              <div className="space-y-3 pt-2">
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                      <Trash2 className="w-4 h-4 text-rose-600" />
                      Limpar Dados de Teste (Base Zera)
                    </h4>
                    <p className="text-[11px] text-rose-700/80 mt-1">
                      Remove condomínios, orçamentos e fornecedores de teste do Firebase e localmente para começar com uma base limpa.
                    </p>
                  </div>
                  <button
                    onClick={handleExecuteClear}
                    disabled={isProcessing}
                    className="px-3 py-2 bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 text-white rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer shadow-xs flex items-center gap-1.5"
                  >
                    {isProcessing ? 'Aguarde...' : 'Limpar Dados'}
                  </button>
                </div>

                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                      <RotateCcw className="w-4 h-4 text-emerald-600" />
                      Restaurar Dados Exemplo
                    </h4>
                    <p className="text-[11px] text-emerald-700/80 mt-1">
                      Recarrega a base completa de condôminos, financeiro e tarefas demonstrativas na nuvem e localmente.
                    </p>
                  </div>
                  <button
                    onClick={handleExecuteReset}
                    disabled={isProcessing}
                    className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer shadow-xs flex items-center gap-1.5"
                  >
                    {isProcessing ? 'Aguarde...' : 'Restaurar Exemplo'}
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => !isProcessing && setShowDataModal(false)}
                disabled={isProcessing}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 font-bold rounded-xl text-xs cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
