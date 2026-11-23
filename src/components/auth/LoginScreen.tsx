import React, { useState, useMemo } from 'react';
import { Condominio, MoradorCondominio, UserProfile, UserRole } from '../../types';
import { Lock, Mail, Eye, EyeOff, ShieldCheck, Building2, UserCheck, AlertCircle, ArrowRight } from 'lucide-react';
import { auth } from '../../lib/firebase';
import { signInAnonymously } from 'firebase/auth';

interface LoginScreenProps {
  onLoginSuccess: (user: UserProfile) => void;
  condominios?: Condominio[];
}

export const MOCK_PROFILES: Record<UserRole, UserProfile> = {
  vos_adm: {
    uid: 'adm-01',
    nome: 'Vitor Soares (VOS Adm)',
    email: 'adm@voscondo.com',
    role: 'vos_adm',
    whatsapp: '5541933000513',
  },
  sindico: {
    uid: 'sind-01',
    nome: 'Natalia (Síndica - Cabral Cruz)',
    email: 'residencialcabralcruz@gmail.com',
    role: 'sindico',
    condominioId: 'COND-101',
    condominioNome: 'Residencial Cabral Cruz',
    whatsapp: '5541998508290',
    vagaVinculada: 'G1-01',
  },
  morador: {
    uid: 'mor-01',
    nome: 'Morador - Residencial Cabral Cruz',
    email: 'morador@cabralcruz.com.br',
    role: 'morador',
    condominioId: 'COND-101',
    condominioNome: 'Residencial Cabral Cruz',
    unidade: 'Unidade Residencial',
    whatsapp: '5541998508290',
    vagaVinculada: 'G1-01',
  },
};

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess, condominios = [] }) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>('vos_adm');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Consolida todos os moradores de todos os condomínios (estado + backup local) com vínculo estrito ao condominioId
  const todosMoradoresPorCondominio = useMemo(() => {
    let backupMap: Record<string, MoradorCondominio[]> = {};
    try {
      const raw = localStorage.getItem('vos_moradores_backup');
      if (raw) backupMap = JSON.parse(raw);
    } catch {}

    const resultado: { condominio: Condominio; morador: MoradorCondominio }[] = [];

    condominios.forEach((c) => {
      const lista =
        Array.isArray(c.moradores) && c.moradores.length > 0
          ? c.moradores
          : Array.isArray(backupMap[c.id])
          ? backupMap[c.id]
          : [];

      lista.forEach((m) => {
        resultado.push({
          condominio: c,
          morador: {
            ...m,
            condominioId: c.id,
            condominioNome: c.nome
          }
        });
      });
    });

    return resultado;
  }, [condominios]);

  const handleRoleChange = (role: UserRole) => {
    setSelectedRole(role);
    setError('');
    setEmail('');
    setPassword('');
  };

  const extrair6PrimeirosDigitos = (doc?: string): string => {
    return (doc || '').replace(/\D/g, '').slice(0, 6);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    const cleanEmail = email.trim().toLowerCase();
    const cleanPassDigits = password.replace(/\D/g, '').slice(0, 6);

    // 1. AUTENTICAÇÃO VOS ADM
    if (selectedRole === 'vos_adm') {
      if (password !== '@Vitor0717' && password !== '123456') {
        setIsLoading(false);
        setError('Credencial inválida para VOS Adm. Informe a senha administrativa oficial.');
        return;
      }

      try {
        await signInAnonymously(auth).catch(() => {});
      } catch {}

      const admProfile: UserProfile = {
        ...MOCK_PROFILES.vos_adm,
        email: cleanEmail || MOCK_PROFILES.vos_adm.email
      };
      sessionStorage.setItem('vos_user_email', admProfile.email);
      sessionStorage.setItem('vos_user_role', admProfile.role);
      setIsLoading(false);
      onLoginSuccess(admProfile);
      return;
    }

    // Validação comum para Síndico e Morador: exigir e-mail e 6 primeiros dígitos do CPF
    if (!cleanEmail) {
      setIsLoading(false);
      setError('Informe o seu e-mail cadastrado no condomínio.');
      return;
    }

    if (cleanPassDigits.length !== 6) {
      setIsLoading(false);
      setError('A senha deve conter os 6 primeiros dígitos do seu CPF (apenas números).');
      return;
    }

    // 2. AUTENTICAÇÃO MORADOR (E-mail cadastrado na planilha + 6 primeiros dígitos do CPF)
    if (selectedRole === 'morador') {
      const registroEncontrado = todosMoradoresPorCondominio.find(({ morador }) => {
        const emailMorador = (morador.email || '').trim().toLowerCase();
        const cpf6 = extrair6PrimeirosDigitos(morador.documento);
        return emailMorador === cleanEmail && cpf6 === cleanPassDigits && cpf6.length === 6;
      });

      if (!registroEncontrado) {
        setIsLoading(false);
        setError(
          'E-mail não encontrado ou os 6 primeiros dígitos do CPF não conferem com a planilha do seu condomínio.'
        );
        return;
      }

      try {
        await signInAnonymously(auth).catch(() => {});
      } catch {}

      const { condominio, morador } = registroEncontrado;
      const blocoPrefix = morador.bloco && morador.bloco !== 'Único' ? `${morador.bloco} - ` : '';
      const moradorProfile: UserProfile = {
        uid: morador.id,
        nome: morador.nomeMorador,
        email: morador.email,
        role: 'morador',
        condominioId: condominio.id,
        condominioNome: condominio.nome,
        unidade: `${blocoPrefix}Unid. ${morador.unidade} (${morador.especificidade})`,
        whatsapp: morador.whatsapp || morador.telefone || '',
        vagaVinculada: morador.vagaGaragem || `Vaga Unid. ${morador.unidade}`
      };

      sessionStorage.setItem('vos_user_email', moradorProfile.email);
      sessionStorage.setItem('vos_user_role', moradorProfile.role);
      setIsLoading(false);
      onLoginSuccess(moradorProfile);
      return;
    }

    // 3. AUTENTICAÇÃO SÍNDICO (EXCLUSIVA PARA O CADASTRO APONTADO COMO SÍNDICO NA BASE)
    if (selectedRole === 'sindico') {
      // Verifica se este e-mail + 6 primeiros dígitos do CPF existem na planilha de moradores
      const todosRegistrosDesteLogin = todosMoradoresPorCondominio.filter(({ morador }) => {
        const emailMorador = (morador.email || '').trim().toLowerCase();
        const cpf6 = extrair6PrimeirosDigitos(morador.documento);
        return emailMorador === cleanEmail && cpf6 === cleanPassDigits && cpf6.length === 6;
      });

      // Filtra apenas o cadastro que foi explicitamente apontado como Síndico (isSindico === true)
      const sindicoApontadoNaBase = todosRegistrosDesteLogin.find(({ morador }) => morador.isSindico === true);

      // Caso o usuário esteja cadastrado na planilha como morador/proprietário mas NÃO esteja apontado como Síndico, bloqueia!
      if (todosRegistrosDesteLogin.length > 0 && !sindicoApontadoNaBase) {
        setIsLoading(false);
        setError(
          'Acesso negado ao perfil Síndico: este e-mail pertence a um cadastro de Morador/Proprietário que não está apontado como Síndico Oficial do condomínio. Utilize a aba "Morador" para entrar.'
        );
        return;
      }

      // Fallback apenas caso o condomínio ainda não tenha nenhum morador marcado como isSindico na base e utilize o e-mail institucional do condomínio
      const condoDireto = !sindicoApontadoNaBase
        ? condominios.find((c) => {
            const listaMoradoresCondo =
              todosMoradoresPorCondominio
                .filter((item) => item.condominio.id === c.id)
                .map((item) => item.morador);
            const jaTemSindicoApontadoNoCondo = listaMoradoresCondo.some((m) => m.isSindico === true);
            if (jaTemSindicoApontadoNoCondo) return false;

            const emailCondo = (c.emailCondominio || '').trim().toLowerCase();
            if (emailCondo !== cleanEmail) return false;
            const cnpj6 = extrair6PrimeirosDigitos(c.cnpj);
            return cnpj6 === cleanPassDigits;
          })
        : undefined;

      if (!sindicoApontadoNaBase && !condoDireto) {
        setIsLoading(false);
        setError(
          'Acesso restrito ao Síndico Oficial apontado na Base do Condomínio. Verifique o e-mail cadastrado e os 6 primeiros dígitos do CPF.'
        );
        return;
      }

      try {
        await signInAnonymously(auth).catch(() => {});
      } catch {}

      const condoAlvo = sindicoApontadoNaBase ? sindicoApontadoNaBase.condominio : condoDireto!;
      const moradorAlvo = sindicoApontadoNaBase?.morador;

      const blocoPrefix =
        moradorAlvo?.bloco && moradorAlvo.bloco !== 'Único' ? `${moradorAlvo.bloco} - ` : '';

      const sindicoProfile: UserProfile = {
        uid: moradorAlvo?.id || `sind-${condoAlvo.id}`,
        nome: moradorAlvo?.nomeMorador || `${condoAlvo.sindicoResponsavel || 'Síndico'} (${condoAlvo.nome})`,
        email: cleanEmail,
        role: 'sindico',
        condominioId: condoAlvo.id,
        condominioNome: condoAlvo.nome,
        unidade: moradorAlvo
          ? `${blocoPrefix}Unid. ${moradorAlvo.unidade} (${moradorAlvo.especificidade})`
          : 'Administração / Sindicância',
        whatsapp: moradorAlvo?.whatsapp || moradorAlvo?.telefone || condoAlvo.numeroCondominio || '',
        vagaVinculada:
          moradorAlvo?.vagaGaragem || (moradorAlvo ? `Vaga Unid. ${moradorAlvo.unidade}` : 'G1-01')
      };

      sessionStorage.setItem('vos_user_email', sindicoProfile.email);
      sessionStorage.setItem('vos_user_role', sindicoProfile.role);
      setIsLoading(false);
      onLoginSuccess(sindicoProfile);
    }
  };

  const emailPlaceholder =
    selectedRole === 'sindico' || selectedRole === 'morador'
      ? 'insira o e-mail cadastrado app Ucondo'
      : MOCK_PROFILES.vos_adm.email;

  const passwordPlaceholder =
    selectedRole === 'sindico' || selectedRole === 'morador'
      ? 'insira 6 primeiros digitos do seu CPF'
      : '••••••••••••';

  const roleLabel =
    selectedRole === 'vos_adm' ? 'VOS ADM' : selectedRole === 'sindico' ? 'SINDICO' : 'MORADOR';

  return (
    <div className="min-h-dvh bg-[#122b17] text-white flex flex-col justify-between p-4 sm:p-8 safe-top safe-bottom relative font-sans">
      <div className="w-full max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8 lg:gap-12 items-center z-10 my-auto py-2 sm:py-4">
        {/* Left Side: Brand Identity */}
        <div className="lg:col-span-6 flex flex-col items-center lg:items-start text-center lg:text-left px-2 sm:px-4">
          <div className="space-y-1.5 sm:space-y-2">
            <div className="inline-block px-3 py-1 bg-emerald-900/60 border border-emerald-700/50 rounded-full text-emerald-300 text-[10px] sm:text-xs font-semibold tracking-widest uppercase mb-1 sm:mb-2">
              PLATAFORMA MULTI-PERFIL VOS
            </div>
            <h1 className="text-4xl sm:text-6xl font-black text-white tracking-wider font-sans">
              VOS
            </h1>
            <p className="text-lg sm:text-2xl font-bold text-emerald-300 tracking-[0.28em] sm:tracking-[0.35em] uppercase">
              CONDOMÍNIOS
            </p>
            <p className="text-xs sm:text-lg font-serif italic text-emerald-100/90 pt-2 sm:pt-4 max-w-md font-medium leading-relaxed">
              Plataforma Integrada de Gestão Comercial (CRM), Operação Condominial (ERP), Chatbot e Saúde VOS.
            </p>
          </div>
        </div>

        {/* Right Side: Lock Screen Card with RBAC Role Selector */}
        <div className="lg:col-span-6 w-full max-w-md mx-auto">
          <div className="bg-[#1b3d22] border-2 border-[#2f6338] rounded-3xl shadow-2xl p-5 sm:p-8 relative overflow-hidden">
            {/* Top Shield Header */}
            <div className="flex items-start gap-4 mb-5 pb-4 border-b border-[#2d5d36]">
              <div className="p-3 bg-emerald-900/80 text-emerald-300 rounded-2xl border border-emerald-600/50 shrink-0 shadow-xs">
                <ShieldCheck className="w-7 h-7" />
              </div>
              <div>
                <h2 className="text-xl font-black text-white tracking-tight">
                  Acesso ao Sistema
                </h2>
                <p className="text-xs text-emerald-200/80 mt-0.5 font-medium">
                  Selecione seu perfil de acesso (RBAC)
                </p>
              </div>
            </div>

            {/* Seletor de Perfil de Entrada (VOS Adm, Síndico, Morador) */}
            <div className="grid grid-cols-3 gap-2 mb-5 bg-[#0f2413] p-1.5 rounded-2xl border border-[#2d5e37]">
              <button
                type="button"
                onClick={() => handleRoleChange('vos_adm')}
                className={`flex flex-col items-center py-2.5 px-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  selectedRole === 'vos_adm'
                    ? 'bg-amber-500 text-slate-950 shadow-md'
                    : 'text-emerald-200/70 hover:text-white hover:bg-[#19381f]'
                }`}
              >
                <ShieldCheck className="w-4 h-4 mb-1" />
                <span>VOS Adm</span>
              </button>

              <button
                type="button"
                onClick={() => handleRoleChange('sindico')}
                className={`flex flex-col items-center py-2.5 px-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  selectedRole === 'sindico'
                    ? 'bg-amber-500 text-slate-950 shadow-md'
                    : 'text-emerald-200/70 hover:text-white hover:bg-[#19381f]'
                }`}
              >
                <Building2 className="w-4 h-4 mb-1" />
                <span>Síndico</span>
              </button>

              <button
                type="button"
                onClick={() => handleRoleChange('morador')}
                className={`flex flex-col items-center py-2.5 px-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  selectedRole === 'morador'
                    ? 'bg-amber-500 text-slate-950 shadow-md'
                    : 'text-emerald-200/70 hover:text-white hover:bg-[#19381f]'
                }`}
              >
                <UserCheck className="w-4 h-4 mb-1" />
                <span>Morador</span>
              </button>
            </div>

            {/* Error Message */}
            {error && (
              <div className="mb-4 p-3.5 bg-rose-900/60 border border-rose-500/50 rounded-2xl text-xs text-rose-100 flex items-start gap-2.5 font-medium">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-emerald-200/90 uppercase tracking-wider">
                  E-MAIL DE ACESSO ({roleLabel})
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-emerald-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    required={selectedRole !== 'vos_adm'}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={emailPlaceholder}
                    className="w-full pl-11 pr-4 py-3 bg-[#0f2413] border border-[#2d5e37] focus:border-amber-400 focus:ring-2 focus:ring-amber-500/20 rounded-2xl text-sm text-white placeholder-emerald-500/80 focus:outline-none transition-all font-medium"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-emerald-200/90 uppercase tracking-wider">
                  SENHA
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-emerald-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    inputMode={selectedRole === 'vos_adm' ? 'text' : 'numeric'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={passwordPlaceholder}
                    className="w-full pl-11 pr-12 py-3 bg-[#0f2413] border border-[#2d5e37] focus:border-amber-400 focus:ring-2 focus:ring-amber-500/20 rounded-2xl text-sm text-white placeholder-emerald-500/80 focus:outline-none transition-all font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3 pl-2 flex items-center text-emerald-400/80 hover:text-emerald-200 transition-colors cursor-pointer"
                    title={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 px-4 bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-black text-sm rounded-2xl shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 group mt-2"
              >
                {isLoading ? (
                  <span>Autenticando...</span>
                ) : (
                  <>
                    <span>Entrar como {selectedRole === 'vos_adm' ? 'VOS Adm' : selectedRole === 'sindico' ? 'Síndico' : 'Morador'}</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>

      <div className="pt-4 pb-1 text-center text-[11px] text-emerald-300/60 font-medium">
        © 2026 VOS CONDO ADMINISTRADORA LTDA • CNPJ 66.072.162/0001-43
      </div>
    </div>
  );
};
