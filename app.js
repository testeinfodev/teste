// UTF-8 Encoding Guaranteed
const URL_PLANILHA_API = "https://script.google.com/macros/s/AKfycbzYMlOmeTgGinTgrOMZesH3tfSCagB3iB91u4xAUUEACOnquTebNVh5fLuF-K3DOGAf/exec";

const STORAGE_KEYS = {
  PERFIL: "seliga_perfil_local_v2",
  OPERADORES: "seliga_operadores_sha256_v2",
  COLETAS: "seliga_coletas_v2",
  TEMPERATURAS: "seliga_temperaturas_v2",
  ENERGIA: "seliga_energia_v2",
  OBJETOS: "seliga_objetos_v2",
  TRECHOS: "seliga_trechos_solo_v2"
};

let usuarioVerificado = null;
let fontePx = 19;
let map = null;
let camadaMarcadores = null;
let camadaTrechos = null;
let camadaTrepidacoes = null;
let userLat = -25.585;
let userLng = -49.405;
let trechoAtual = [];
let trechosGravados = [];
let ultimaRespostaBot = "Olá! Estou conectado ao painel Se Liga PR.";

let streamRA = null;
let loopRA = null;
let ultimoFrameCinza = null;
let ultimaFalaRA = 0;

// Senhas padrão pré-calculadas com SHA-256 (senhas originais nunca são exibidas na interface)
// "1234" -> 03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4
// "A1@B" -> c20c64053a7a2b5788f596b1f81b396b20eb5d98ef5a8981f6e33c18b62c25f0
let operadoresCadastrados = [
  {
    nome: "Monitor Se Liga",
    cpf: "000.000.000-00",
    email: "monitor@escola.pr.gov.br",
    telefone: "(41) 99999-0001",
    entropia: "13.3",
    senhaHash: "03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4"
  },
  {
    nome: "Equipe Sustentável",
    cpf: "111.111.111-11",
    email: "equipe@escola.pr.gov.br",
    telefone: "(41) 99999-0002",
    entropia: "20.8",
    senhaHash: "c20c64053a7a2b5788f596b1f81b396b20eb5d98ef5a8981f6e33c18b62c25f0"
  }
];

let pontosColeta = [
  { material: "Garrafas PET", ponto: "Base Escola (Padrão)", kg: 30, lat: -25.585, lng: -49.405, equipe: "Equipe Base", telefone: "(41) 99999-0001" },
  { material: "Caixas de Leite (Tetra Pak)", ponto: "Associação Bairro Sul", kg: 20, lat: -25.588, lng: -49.408, equipe: "Logística 1B", telefone: "(41) 99999-0002" }
];

let registrosTemperatura = [
  { equipe: "Física 2A (Exemplo)", caixaSem: 34.0, caixaCom: 27.5, aguaIni: 21.0, aguaFim: 43.0, massaKg: 20 }
];

let aparelhosEnergia = [
  { nome: "Chuveiro Elétrico", potenciaW: 5500, pessoas: 4, minutosDia: 10 },
  { nome: "Geladeira", potenciaW: 250, pessoas: 4, minutosDia: 720 },
  { nome: "Iluminação LED", potenciaW: 40, pessoas: 4, minutosDia: 240 }
];

let objetosRA = [
  { nome: "Sinaleiro Vermelho", alerta: "Sinal vermelho: pare e aguarde antes de atravessar.", origem: "Lista Pronta" },
  { nome: "Sinaleiro Amarelo", alerta: "Sinal amarelo: atenção, o sinal vai fechar.", origem: "Lista Pronta" },
  { nome: "Sinaleiro Verde", alerta: "Sinal verde: passagem liberada com atenção.", origem: "Lista Pronta" },
  { nome: "Carro", alerta: "Veículo detectado à frente: mantenha distância segura.", origem: "Lista Pronta" },
  { nome: "Porta", alerta: "Porta identificada à frente.", origem: "Lista Pronta" },
  { nome: "Piso Tátil / Calçada", alerta: "Faixa ou piso tátil detectado: siga a linha guia.", origem: "Lista Pronta" },
  { nome: "Buraco / Desnível", alerta: "Atenção: irregularidade ou buraco no solo.", origem: "Lista Pronta" }
];

// ==================== INICIALIZAÇÃO ====================
window.addEventListener("DOMContentLoaded", () => {
  carregarEstadoLocal();
  aplicarPerfilVisual();
  montarTecladoSenha();
  atualizarEntropiaUI();
  renderTabelaOperadores();
  renderTabelaColetas();
  renderTabelaTemperaturas();
  recalcularEnergiaETabela();
  renderTabelaObjetos();
  renderTabelaEventosSolo();
  sincronizarTudoDaPlanilha();
});

function carregarEstadoLocal() {
  const sOp = localStorage.getItem(STORAGE_KEYS.OPERADORES);
  if (sOp) {
    const parsed = JSON.parse(sOp);
    if (Array.isArray(parsed) && parsed.length > 0) operadoresCadastrados = parsed;
  }

  const sColetas = localStorage.getItem(STORAGE_KEYS.COLETAS);
  if (sColetas) pontosColeta = JSON.parse(sColetas);

  const sTemp = localStorage.getItem(STORAGE_KEYS.TEMPERATURAS);
  if (sTemp) registrosTemperatura = JSON.parse(sTemp);

  const sEnergia = localStorage.getItem(STORAGE_KEYS.ENERGIA);
  if (sEnergia) aparelhosEnergia = JSON.parse(sEnergia);

  const sObj = localStorage.getItem(STORAGE_KEYS.OBJETOS);
  if (sObj) objetosRA = JSON.parse(sObj);

  const sTrechos = localStorage.getItem(STORAGE_KEYS.TRECHOS);
  if (sTrechos) trechosGravados = JSON.parse(sTrechos);
}

function salvarLocal(chave, valor) {
  localStorage.setItem(chave, JSON.stringify(valor));
}

function falar(texto) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const fala = new SpeechSynthesisUtterance(texto);
  fala.lang = "pt-BR";
  window.speechSynthesis.speak(fala);
}

function vibrar(padrao = [120, 60, 120]) {
  if ("vibrate" in navigator) {
    navigator.vibrate(padrao);
  }
}

// ==================== MÁSCARAS CPF E WHATSAPP ====================
function mascaraCPF(campo) {
  let v = campo.value.replace(/\D/g, "").slice(0, 11);
  v = v.replace(/(\d{3})(\d)/, "$1.$2");
  v = v.replace(/(\d{3})(\d)/, "$1.$2");
  v = v.replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  campo.value = v;
}

function mascaraTelefone(campo) {
  let v = campo.value.replace(/\D/g, "").slice(0, 11);
  if (v.length > 10) {
    v = v.replace(/^(\d{2})(\d{5})(\d{4}).*/, "($1) $2-$3");
  } else if (v.length > 6) {
    v = v.replace(/^(\d{2})(\d{4})(\d{0,4}).*/, "($1) $2-$3");
  } else if (v.length > 2) {
    v = v.replace(/^(\d{2})(\d{0,5})/, "($1) $2");
  }
  campo.value = v;
}

function formatarLinkWhatsApp(telefone, mensagem) {
  let digits = String(telefone || "").replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) {
    digits = "55" + digits;
  }
  const textoCodificado = encodeURIComponent(mensagem);
  return digits.length >= 12
    ? `https://wa.me/${digits}?text=${textoCodificado}`
    : `https://wa.me/?text=${textoCodificado}`;
}

// ==================== CRIPTOGRAFIA SHA-256 (WEB CRYPTO + FALLBACK) ====================
async function gerarHashSHA256(texto) {
  if (window.crypto && window.crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(texto);
    const hashBuffer = await window.crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
  }
  // Fallback SHA-256 puro em JS caso o navegador esteja em contexto sem crypto.subtle
  return sha256Fallback(texto);
}

function sha256Fallback(ascii) {
  function rightRotate(value, amount) {
    return (value >>> amount) | (value << (32 - amount));
  }
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = "";
  const words = [];
  const asciiBitLength = ascii.length * 8;
  const hash = [];
  const k = [];
  let primeCounter = 0;
  const isComposite = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }
  ascii += "\x80";
  while ((ascii.length % 64) - 56) ascii += "\x00";
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;
  for (let j = 0; j < words.length;) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15], w2 = w[i - 2];
      const a = hash[0], e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash.unshift((temp1 + temp2) | 0);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
  }
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? "0" : "") + b.toString(16);
    }
  }
  return result;
}

// ==================== PERFIL LOCAL (CORES E LETRAS) ====================
function alterarFonte(delta) {
  fontePx = Math.max(15, Math.min(32, fontePx + delta));
  salvarPerfilLocal();
  aplicarPerfilVisual();
}

function aplicarPerfilVisual() {
  const salvo = JSON.parse(localStorage.getItem(STORAGE_KEYS.PERFIL) || "null");
  const selectTema = document.getElementById("seletor-tema");

  if (salvo && !selectTema.dataset.iniciado) {
    fontePx = salvo.fontePx || 19;
    selectTema.value = salvo.tema || "tema-alto-contraste";
    selectTema.dataset.iniciado = "1";
  }

  document.body.className = selectTema.value;
  document.documentElement.style.setProperty("--fonte", fontePx + "px");
  salvarPerfilLocal();
  if (map) {
    setTimeout(() => map.invalidateSize(), 150);
  }
}

function salvarPerfilLocal() {
  const tema = document.getElementById("seletor-tema").value;
  localStorage.setItem(STORAGE_KEYS.PERFIL, JSON.stringify({ fontePx, tema }));
  document.getElementById("status-perfil-local").innerText = `Salvo no aparelho (${fontePx}px)`;
}

// ==================== ABAS ====================
function trocarAba(idAba) {
  document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
  document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
  document.getElementById(idAba).classList.add("active");
  const btn = document.querySelector(`.tab-btn[data-tab="${idAba}"]`);
  if (btn) btn.classList.add("active");

  if (idAba === "aba-coleta") {
    iniciarMapa();
    atualizarMapaEPontoProximo(true);
  } else if (idAba === "aba-temp-energia") {
    desenharGraficoEnergia();
  }
}

// ==================== ABA 1: CADASTRO, SENHA & SHA-256 ====================
function montarTecladoSenha() {
  const teclas = ["1","2","3","4","5","6","7","8","9","0","A","B","C","@","#"];
  const container = document.getElementById("teclado-senha");
  container.innerHTML = "";
  teclas.forEach(t => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "key";
    btn.innerText = t;
    btn.onclick = () => {
      const campo = document.getElementById("campo-senha");
      campo.value += t;
      atualizarEntropiaUI();
      falar(t);
    };
    container.appendChild(btn);
  });
}

function calcularEntropiaBits(senha) {
  const L = senha.length;
  if (L === 0) return { L: 0, C: 10, H: "0.0" };
  let C = 10;
  if (/[a-z]/.test(senha)) C += 26;
  if (/[A-Z]/.test(senha)) C += 26;
  if (/[^a-zA-Z0-9]/.test(senha)) C += 10;
  const H = (L * Math.log2(C)).toFixed(1);
  return { L, C, H };
}

async function atualizarEntropiaUI() {
  const senha = document.getElementById("campo-senha").value;
  const { L, C, H } = calcularEntropiaBits(senha);
  if (!senha) {
    document.getElementById("info-entropia").innerText =
      "Comprimento (L): 0 | Conjunto (C): 10 | Entropia (H): 0.0 bits | Hash SHA-256: aguardando...";
    return;
  }
  const hash = await gerarHashSHA256(senha);
  document.getElementById("info-entropia").innerText =
    `Comprimento (L): ${L} | Conjunto (C): ${C} | Entropia (H): ${H} bits | SHA-256: ${hash.slice(0, 16)}...`;
}

function limparSenha() {
  document.getElementById("campo-senha").value = "";
  atualizarEntropiaUI();
}

function renderTabelaOperadores() {
  const tbody = document.querySelector("#tabela-senhas tbody");
  tbody.innerHTML = "";
  operadoresCadastrados.forEach(op => {
    const hashCurto = op.senhaHash ? `${op.senhaHash.slice(0, 14)}...${op.senhaHash.slice(-6)}` : "SHA-256 Oculto";
    const msgWhats = `Olá ${op.nome}! Seu acesso ao Painel Se Liga PR está ativo.`;
    const linkWhats = formatarLinkWhatsApp(op.telefone, msgWhats);

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escaparHTML(op.nome)}</td>
      <td>${escaparHTML(op.cpf || "-")}</td>
      <td>${escaparHTML(op.email || "-")}</td>
      <td>${escaparHTML(op.telefone || "-")}</td>
      <td>${escaparHTML(String(op.entropia || "0"))} bits</td>
      <td title="Senha protegida por SHA-256">${escaparHTML(hashCurto)}</td>
      <td><a class="btn btn-whatsapp btn-pequeno" href="${linkWhats}" target="_blank" rel="noopener">💬 WhatsApp</a></td>
    `;
    tbody.appendChild(tr);
  });
}

async function cadastrarOperadorComSHA256() {
  const nome = document.getElementById("cad-nome").value.trim();
  const cpf = document.getElementById("cad-cpf").value.trim();
  const email = document.getElementById("cad-email").value.trim();
  const telefone = document.getElementById("cad-telefone").value.trim();
  const senha = document.getElementById("campo-senha").value.trim();

  if (!nome || !cpf || !email || !telefone) {
    msg("status-senha", "⚠️ Preencha Nome, CPF, E-mail e Telefone (WhatsApp) antes de cadastrar.");
    falar("Preencha nome, CPF, e-mail e telefone.");
    return;
  }
  if (senha.length < 4) {
    msg("status-senha", "⚠️ A senha deve ter pelo menos 4 caracteres.");
    falar("A senha deve ter pelo menos 4 caracteres.");
    return;
  }

  const { H } = calcularEntropiaBits(senha);
  const senhaHash = await gerarHashSHA256(senha);
  const registro = { nome, cpf, email, telefone, entropia: H, senhaHash };

  const idxExistente = operadoresCadastrados.findIndex(o => o.cpf === cpf || o.senhaHash === senhaHash);
  if (idxExistente >= 0) {
    operadoresCadastrados[idxExistente] = registro;
  } else {
    operadoresCadastrados.push(registro);
  }

  salvarLocal(STORAGE_KEYS.OPERADORES, operadoresCadastrados);
  renderTabelaOperadores();
  await enviarParaPlanilha("cadastrarOperador", registro);

  msg("status-senha", `✅ Cadastro salvo com criptografia SHA-256 (${H} bits). Clique em "Verificar Hash e Entrar".`);
  falar("Cadastro realizado com criptografia SHA-256.");
}

async function verificarELogarSHA256() {
  await sincronizarSenhas(true);
  const senhaDigitada = document.getElementById("campo-senha").value.trim();
  if (!senhaDigitada) {
    msg("status-senha", "⚠️ Digite sua senha para verificar o hash SHA-256.");
    return;
  }

  const hashDigitado = await gerarHashSHA256(senhaDigitada);
  const encontrado = operadoresCadastrados.find(op => String(op.senhaHash).trim() === hashDigitado);

  if (!encontrado) {
    usuarioVerificado = null;
    msg("status-senha", "❌ Acesso negado: hash SHA-256 não encontrado na tabela. Cadastre-se primeiro.");
    falar("Senha não encontrada. Cadastre seus dados antes de entrar.");
    return;
  }

  usuarioVerificado = encontrado;
  document.getElementById("coleta-equipe").value = encontrado.nome;
  document.getElementById("coleta-whatsapp").value = encontrado.telefone || "";
  document.getElementById("bot-telefone").value = encontrado.telefone || "";
  document.getElementById("temp-equipe").value = encontrado.nome;

  document.getElementById("aviso-login-coleta").innerText =
    `✅ Operador verificado via SHA-256: ${encontrado.nome} | WhatsApp: ${encontrado.telefone}`;
  msg("status-senha", `🔓 Hash SHA-256 verificado! Bem-vindo(a), ${encontrado.nome}.`);
  falar(`Acesso liberado para ${encontrado.nome}.`);
  trocarAba("aba-coleta");
}

function exigirSenhaVerificada(campoStatusId) {
  if (!usuarioVerificado) {
    msg(campoStatusId, "🔒 Verifique sua senha (SHA-256) na Aba 1 antes de salvar.");
    falar("Verifique sua senha na primeira aba antes de salvar.");
    return false;
  }
  return true;
}

// ==================== ABA 2: COLETA, MAPA, TREPIDAÇÕES & BÚSSOLA ====================
function normalizarNumero(v) {
  if (typeof v === "number") return v;
  if (typeof v === "string") return parseFloat(v.replace(",", ".").trim());
  return NaN;
}

function coordsValidas(lat, lng) {
  return !isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

function calcularDistanciaMetros(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function direcaoCardeal(lat1, lon1, lat2, lon2) {
  const ns = lat2 >= lat1 ? "Norte" : "Sul";
  const lo = lon2 >= lon1 ? "Leste" : "Oeste";
  return `${ns}-${lo}`;
}

function capturarGPSColeta() {
  if (!navigator.geolocation) {
    msg("status-coleta", "⚠️ Geolocalização não suportada neste navegador.");
    return;
  }
  navigator.geolocation.getCurrentPosition(pos => {
    userLat = pos.coords.latitude;
    userLng = pos.coords.longitude;
    document.getElementById("coleta-lat").value = userLat.toFixed(6);
    document.getElementById("coleta-lng").value = userLng.toFixed(6);
    atualizarMapaEPontoProximo(true);
    falar("Coordenadas GPS capturadas.");
  }, () => {
    msg("status-coleta", "⚠️ Não foi possível obter o GPS. Verifique a permissão.");
  });
}

async function salvarColeta() {
  if (!exigirSenhaVerificada("status-coleta")) return;

  const material = document.getElementById("coleta-material").value;
  const ponto = document.getElementById("coleta-ponto").value.trim() || "Ponto de Coleta";
  const kg = normalizarNumero(document.getElementById("coleta-kg").value) || 0;
  const lat = normalizarNumero(document.getElementById("coleta-lat").value);
  const lng = normalizarNumero(document.getElementById("coleta-lng").value);
  const equipe = document.getElementById("coleta-equipe").value.trim() || usuarioVerificado.nome;
  const telefone = document.getElementById("coleta-whatsapp").value.trim() || usuarioVerificado.telefone || "";

  if (!coordsValidas(lat, lng)) {
    msg("status-coleta", "⚠️ Latitude ou longitude inválida.");
    return;
  }

  const novaColeta = { material, ponto, kg, lat, lng, equipe, telefone };
  pontosColeta.push(novaColeta);
  salvarLocal(STORAGE_KEYS.COLETAS, pontosColeta);
  renderTabelaColetas();
  atualizarMapaEPontoProximo(true);

  await enviarParaPlanilha("salvarColeta", novaColeta);
  msg("status-coleta", `✅ Coleta de ${material} (${kg} kg) salva na tabela.`);
  falar(`Coleta de ${material} salva.`);
}

function enviarRotaWhatsApp() {
  const mat = document.getElementById("coleta-material").value;
  const ponto = document.getElementById("coleta-ponto").value.trim() || "Ponto de Coleta";
  const kg = document.getElementById("coleta-kg").value;
  const lat = document.getElementById("coleta-lat").value;
  const lng = document.getElementById("coleta-lng").value;
  const tel = document.getElementById("coleta-whatsapp").value.trim();

  const texto =
    `♻️ *Coleta Se Liga PR*\n` +
    `• Material: ${mat}\n` +
    `• Ponto: ${ponto} (${kg} kg)\n` +
    `• Localização: https://maps.google.com/?q=${lat},${lng}`;

  window.open(formatarLinkWhatsApp(tel, texto), "_blank", "noopener");
}

function renderTabelaColetas() {
  const tbody = document.querySelector("#tabela-coletas tbody");
  tbody.innerHTML = "";
  pontosColeta.forEach(p => {
    const lat = normalizarNumero(p.lat);
    const lng = normalizarNumero(p.lng);
    const dist = coordsValidas(lat, lng) ? Math.round(calcularDistanciaMetros(userLat, userLng, lat, lng)) + " m" : "--";
    const msgW = `♻️ Coleta Se Liga PR: ${p.material} (${p.kg} kg) em ${p.ponto}. Mapa: https://maps.google.com/?q=${lat},${lng}`;
    const linkW = formatarLinkWhatsApp(p.telefone, msgW);

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escaparHTML(p.material || "Reciclável")}</td>
      <td>${escaparHTML(p.ponto || "Ponto")}</td>
      <td>${escaparHTML(String(p.kg || 0))}</td>
      <td>${dist}</td>
      <td>${escaparHTML(p.equipe || "-")}</td>
      <td><a class="btn btn-whatsapp btn-pequeno" href="${linkW}" target="_blank" rel="noopener">💬 Enviar</a></td>
    `;
    tbody.appendChild(tr);
  });
}

function iniciarMapa() {
  if (!document.getElementById("map")) return;
  if (map) {
    map.invalidateSize();
    return;
  }
  map = L.map("map").setView([userLat, userLng], 15);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap"
  }).addTo(map);
  camadaMarcadores = L.layerGroup().addTo(map);
  camadaTrechos = L.layerGroup().addTo(map);
  camadaTrepidacoes = L.layerGroup().addTo(map);
  atualizarMapaEPontoProximo(true);
}

function enquadrarMapa() {
  if (!map) return;
  const coords = [];
  if (coordsValidas(userLat, userLng)) coords.push([userLat, userLng]);
  pontosColeta.forEach(p => {
    const lat = normalizarNumero(p.lat);
    const lng = normalizarNumero(p.lng);
    if (coordsValidas(lat, lng)) coords.push([lat, lng]);
  });
  trechosGravados.forEach(t => {
    if (coordsValidas(t.lat, t.lng)) coords.push([t.lat, t.lng]);
  });
  if (coords.length > 1) {
    map.fitBounds(coords, { padding: [35, 35], maxZoom: 16 });
  } else if (coords.length === 1) {
    map.setView(coords[0], 15);
  }
}

function atualizarMapaEPontoProximo(ajustarZoom = false) {
  if (!camadaMarcadores || !map) return;
  camadaMarcadores.clearLayers();
  camadaTrechos.clearLayers();
  camadaTrepidacoes.clearLayers();

  if (coordsValidas(userLat, userLng)) {
    L.circleMarker([userLat, userLng], { color: "#00D4FF", radius: 10, fillOpacity: 1 })
      .addTo(camadaMarcadores)
      .bindPopup("📍 Você está aqui");
  }

  // Renderizar trepidações, buracos e pisos táteis no mapa
  const iconeTrepidacao = L.divIcon({
    className: "pino-trepidacao-wrapper",
    html: '<div class="pino-trepidacao-circulo"></div>',
    iconSize: [24, 24],
    iconAnchor: [12, 12]
  });

  trechosGravados.forEach(t => {
    if (Array.isArray(t.coords) && t.coords.length >= 2) {
      L.polyline(t.coords, {
        color: "#00FFFF",
        weight: 4,
        dashArray: "8, 8"
      }).addTo(camadaTrechos).bindPopup(`🛤️ ${escaparHTML(t.label)}`);
    }
    const tLat = normalizarNumero(t.lat);
    const tLng = normalizarNumero(t.lng);
    if (coordsValidas(tLat, tLng)) {
      const mTrep = L.marker([tLat, tLng], { icon: iconeTrepidacao, zIndexOffset: 400 }).addTo(camadaTrepidacoes);
      const textoPopup = `⚠️ ${t.evento}: ${t.detalhe} (${t.hora})`;
      mTrep.bindPopup(textoPopup);
      mTrep.on("click", () => falar(textoPopup));
    }
  });

  const validos = pontosColeta
    .map(p => ({ ...p, lat: normalizarNumero(p.lat), lng: normalizarNumero(p.lng), kg: normalizarNumero(p.kg) || 0 }))
    .filter(p => coordsValidas(p.lat, p.lng));

  if (validos.length === 0) return;

  let idxMenor = 0;
  let menorDist = Infinity;
  validos.forEach((p, idx) => {
    const d = calcularDistanciaMetros(userLat, userLng, p.lat, p.lng);
    if (d < menorDist) {
      menorDist = d;
      idxMenor = idx;
    }
  });

  const iconeLimao = L.divIcon({
    className: "pino-proximo-wrapper",
    html: '<div class="pino-proximo-circulo"></div>',
    iconSize: [32, 32],
    iconAnchor: [16, 16]
  });

  validos.forEach((p, idx) => {
    const dMetros = Math.round(calcularDistanciaMetros(userLat, userLng, p.lat, p.lng));
    const dir = direcaoCardeal(userLat, userLng, p.lat, p.lng);
    const distFmt = dMetros >= 1000 ? `${(dMetros / 1000).toFixed(2)} km` : `${dMetros} m`;
    const desc = `${p.material || "Material"} — ${p.ponto} (${p.kg} kg) | Menor distância: ${distFmt} (${dir})`;

    const marker = idx === idxMenor
      ? L.marker([p.lat, p.lng], { icon: iconeLimao, zIndexOffset: 500 }).addTo(camadaMarcadores)
      : L.marker([p.lat, p.lng]).addTo(camadaMarcadores);

    if (idx === idxMenor) {
      document.getElementById("alvo-menor-distancia").innerText = `${p.ponto} [${p.material || "Material"}] (${p.kg} kg)`;
      document.getElementById("detalhe-menor-distancia").innerText = `${distFmt} (${dir})`;
    }

    marker.bindPopup(desc);
    marker.on("click", () => falar(desc));
  });

  renderTabelaColetas();
  if (ajustarZoom) enquadrarMapa();
}

function ativarGPSBussola() {
  falar("GPS em movimento e bússola ativados.");
  if (navigator.geolocation) {
    navigator.geolocation.watchPosition(pos => {
      userLat = pos.coords.latitude;
      userLng = pos.coords.longitude;
      const vel = pos.coords.speed ? (pos.coords.speed * 3.6).toFixed(1) : "0.0";
      document.getElementById("velocidade-gps").innerText = `${vel} km/h`;

      trechoAtual.push([userLat, userLng]);
      if (trechoAtual.length === 2) {
        trechosGravados.unshift({
          hora: new Date().toLocaleTimeString(),
          evento: "Trajeto GPS",
          detalhe: "Deslocamento monitorado",
          lat: userLat,
          lng: userLng,
          coordsTexto: `${userLat.toFixed(5)}, ${userLng.toFixed(5)}`,
          label: "Trajeto GPS",
          coords: [...trechoAtual]
        });
        salvarLocal(STORAGE_KEYS.TRECHOS, trechosGravados);
        renderTabelaEventosSolo();
        trechoAtual = [[userLat, userLng]];
      }
      atualizarMapaEPontoProximo(false);
    }, null, { enableHighAccuracy: true });
  }

  if (window.DeviceOrientationEvent) {
    if (typeof DeviceOrientationEvent.requestPermission === "function") {
      DeviceOrientationEvent.requestPermission().then(res => {
        if (res === "granted") window.addEventListener("deviceorientation", atualizarBussola);
      });
    } else {
      window.addEventListener("deviceorientationabsolute", atualizarBussola);
      window.addEventListener("deviceorientation", atualizarBussola);
    }
  }
}

function atualizarBussola(event) {
  let graus = event.webkitCompassHeading || (event.alpha != null ? 360 - event.alpha : null);
  if (graus !== null && !isNaN(graus)) {
    graus = Math.round(((graus % 360) + 360) % 360);
    let ponto = "Norte";
    if (graus >= 45 && graus < 135) ponto = "Leste";
    else if (graus >= 135 && graus < 225) ponto = "Sul";
    else if (graus >= 225 && graus < 315) ponto = "Oeste";
    document.getElementById("bussola-info").innerText = `${graus}° (${ponto})`;
  }
}

function lerDirecaoMaisProxima() {
  const alvo = document.getElementById("alvo-menor-distancia").innerText;
  const dist = document.getElementById("detalhe-menor-distancia").innerText;
  falar(`Ponto de menor distância: ${alvo}. Distância: ${dist}.`);
}

function lerResumoColeta() {
  const mat = document.getElementById("coleta-material").value;
  const ponto = document.getElementById("coleta-ponto").value || "Ponto";
  const kg = document.getElementById("coleta-kg").value;
  falar(`Material: ${mat}. Ponto: ${ponto}. Quantidade: ${kg} quilos.`);
}

// ==================== CHATBOT INTEGRADO AO SISTEMA & WHATSAPP ====================
function usarComandoRapidoBot() {
  const sel = document.getElementById("bot-comando-rapido");
  if (sel.value) {
    document.getElementById("chat-input").value = sel.options[sel.selectedIndex].text;
    enviarMensagemChatbot();
  }
}

function enviarMensagemChatbot() {
  const input = document.getElementById("chat-input");
  const pergunta = input.value.trim();
  if (!pergunta) return;

  adicionarBolhaChat("user", pergunta);
  input.value = "";

  const q = pergunta.toLowerCase();
  let resposta = "";

  if (q.includes("distancia") || q.includes("distância") || q.includes("proximo") || q.includes("próximo") || q.includes("coleta")) {
    const alvo = document.getElementById("alvo-menor-distancia").innerText;
    const dist = document.getElementById("detalhe-menor-distancia").innerText;
    resposta = `🟢 O ponto de coleta de menor distância é: ${alvo}, localizado a ${dist} da sua posição atual.`;
  } else if (q.includes("trepida") || q.includes("buraco") || q.includes("solo") || q.includes("piso")) {
    const qtd = trechosGravados.length;
    const ultimo = trechosGravados[0];
    resposta = qtd > 0
      ? `⚠️ Há ${qtd} registro(s) de solo/trepidação marcados no mapa. O mais recente foi "${ultimo.evento}: ${ultimo.detalhe}" nas coordenadas ${ultimo.coordsTexto}.`
      : "✅ Nenhuma trepidação ou buraco crítico registrado no mapa até o momento.";
  } else if (q.includes("temp") || q.includes("calor") || q.includes("agua") || q.includes("água")) {
    const ult = registrosTemperatura[registrosTemperatura.length - 1];
    resposta = ult
      ? `🌡️ Última medição (${ult.equipe}): Caixa sem proteção = ${ult.caixaSem}°C | Caixa com proteção = ${ult.caixaCom}°C | Água aquecida = ${ult.aguaFim}°C.`
      : "🌡️ Ainda não há medições de temperatura registradas.";
  } else if (q.includes("energia") || q.includes("luz") || q.includes("economia") || q.includes("chuveiro")) {
    const gasto = document.getElementById("total-mensal-rs").innerText;
    const econ = document.getElementById("total-economia-rs").innerText;
    resposta = `⚡ Gasto elétrico mensal estimado: ${gasto}. Com o sistema térmico solar, a economia estimada é de ${econ} por mês.`;
  } else {
    resposta = "🤖 Comandos disponíveis: pergunte sobre 'menor distância', 'trepidação no mapa', 'temperatura' ou 'economia de energia'.";
  }

  ultimaRespostaBot = resposta;
  adicionarBolhaChat("bot", resposta);
  falar(resposta.replace(/[🟢⚠️✅🌡️⚡🤖]/g, ""));
}

function adicionarBolhaChat(tipo, texto) {
  const box = document.getElementById("chat-historico");
  const div = document.createElement("div");
  div.className = tipo === "user" ? "msg-user" : "msg-bot";
  div.innerHTML = tipo === "user"
    ? `<strong>👤 Você:</strong> ${escaparHTML(texto)}`
    : `<strong>🤖 Assistente Se Liga:</strong> ${escaparHTML(texto)}`;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function enviarUltimaRespostaWhatsApp() {
  const tel = document.getElementById("bot-telefone").value.trim() ||
    document.getElementById("coleta-whatsapp").value.trim();
  const msgTexto = `🤖 *Chatbot Se Liga PR*\n${ultimaRespostaBot}\n📍 Mapa: https://maps.google.com/?q=${userLat},${userLng}`;
  window.open(formatarLinkWhatsApp(tel, msgTexto), "_blank", "noopener");
}

// ==================== CÂMERA IA / RA (SOLO, PISO TÁTIL, VIBRAÇÃO & OBJETOS) ====================
async function iniciarCameraIARA() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    alert("Câmera não disponível neste navegador.");
    return;
  }
  try {
    streamRA = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" },
      audio: false
    });
    const video = document.getElementById("video-ra");
    video.srcObject = streamRA;
    document.getElementById("overlay-ra").innerText = "IA/RA ativa: analisando solo, piso tátil, vibração e sinais...";

    if (loopRA) clearInterval(loopRA);
    loopRA = setInterval(processarQuadroCamera, 800);
  } catch (err) {
    document.getElementById("overlay-ra").innerText = "⚠️ Permissão de câmera negada ou indisponível.";
  }
}

function pararCameraIARA() {
  if (loopRA) clearInterval(loopRA);
  if (streamRA) {
    streamRA.getTracks().forEach(t => t.stop());
    streamRA = null;
  }
  document.getElementById("overlay-ra").innerText = "Câmera desligada.";
}

function processarQuadroCamera() {
  const video = document.getElementById("video-ra");
  const canvas = document.getElementById("canvas-ra");
  if (!video || video.readyState < 2) return;

  const w = 120;
  const h = 90;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(video, 0, 0, w, h);

  const frame = ctx.getImageData(0, 0, w, h).data;
  const cinzaAtual = new Float32Array(w * h);

  let somaR = 0, somaG = 0, somaB = 0;
  const totalPixels = w * h;
  let variacaoMovimento = 0;
  let bordasVerticais = 0;

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const r = frame[idx], g = frame[idx + 1], b = frame[idx + 2];
    somaR += r; somaG += g; somaB += b;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    cinzaAtual[i] = lum;

    if (ultimoFrameCinza) {
      variacaoMovimento += Math.abs(lum - ultimoFrameCinza[i]);
    }
    if (i % w > 0 && Math.abs(lum - cinzaAtual[i - 1]) > 45) {
      bordasVerticais++;
    }
  }

  const diffMedio = ultimoFrameCinza ? variacaoMovimento / totalPixels : 0;
  ultimoFrameCinza = cinzaAtual;

  const avgR = somaR / totalPixels;
  const avgG = somaG / totalPixels;
  const avgB = somaB / totalPixels;

  let deteccaoCor = "Analisando cena...";
  if (avgR > avgG * 1.45 && avgR > avgB * 1.45 && avgR > 90) {
    deteccaoCor = "Sinaleiro / Alerta VERMELHO detectado";
  } else if (avgG > avgR * 1.25 && avgG > avgB * 1.25 && avgG > 85) {
    deteccaoCor = "Sinaleiro / Área VERDE detectada";
  } else if (avgR > 130 && avgG > 120 && avgB < 80) {
    deteccaoCor = "Sinaleiro / Faixa AMARELA detectada";
  } else if (bordasVerticais > 380) {
    deteccaoCor = "Piso Tátil / Estrutura / Porta / Veículo em destaque";
  } else {
    deteccaoCor = "Ambiente em monitoramento (Sem sinal crítico)";
  }

  document.getElementById("status-objeto-ra").innerText = deteccaoCor;

  if (diffMedio > 22) {
    document.getElementById("status-vibracao").innerText = "⚠️ TREPIDAÇÃO / DESNÍVEL NO SOLO!";
    document.getElementById("status-solo").innerText = "Possível buraco ou piso irregular";
    vibrar([150, 80, 150]);
    registrarEventoSolo("Trepidação / Solo", `Variação ${diffMedio.toFixed(1)} — ${deteccaoCor}`, true);
    alertarVozRA(`Atenção: trepidação ou irregularidade no solo gravada no mapa. ${deteccaoCor}.`);
  } else {
    document.getElementById("status-vibracao").innerText = "Estável";
    document.getElementById("status-solo").innerText = bordasVerticais > 380 ? "Linha / Piso tátil visível" : "Solo regular";
    if (deteccaoCor.includes("VERMELHO")) {
      alertarVozRA("Atenção: sinal ou alerta vermelho na câmera.");
    }
  }
}

function alertarVozRA(mensagem) {
  document.getElementById("alerta-acessibilidade-ra").innerText = mensagem;
  const agora = Date.now();
  if (agora - ultimaFalaRA > 5000) {
    ultimaFalaRA = agora;
    falar(mensagem);
  }
}

function simularTrepidacaoNoMapa() {
  vibrar([180, 80, 180]);
  registrarEventoSolo("Trepidação / Buraco", "Alerta de desnível marcado no mapa para PcD e coletores", true);
  falar("Alerta de trepidação marcado no mapa.");
}

function registrarTrechoSoloManual() {
  registrarEventoSolo("Piso Tátil / Rota", "Trecho de calçada tátil gravado no mapa", true);
  falar("Trecho de piso tátil gravado no mapa.");
}

function registrarEventoSolo(evento, detalhe, gravarLinhaMapa = false) {
  const campoRua = document.getElementById("rua-trepidacao");
  const ruaInformada = campoRua ? campoRua.value.trim() : "";
  const detalheFinal = ruaInformada ? `${detalhe} — Rua: ${ruaInformada}` : detalhe;
  const coordsTexto = `${userLat.toFixed(5)}, ${userLng.toFixed(5)}`;
  const novoEv = {
    hora: new Date().toLocaleTimeString(),
    evento,
    detalhe: detalheFinal,
    rua: ruaInformada,
    lat: userLat,
    lng: userLng,
    coordsTexto,
    label: `${evento}: ${detalheFinal}`,
    coords: gravarLinhaMapa ? [[userLat, userLng], [userLat - 0.00015, userLng + 0.00015]] : []
  };
  trechosGravados.unshift(novoEv);
  trechosGravados = trechosGravados.slice(0, 50);
  salvarLocal(STORAGE_KEYS.TRECHOS, trechosGravados);
  renderTabelaEventosSolo();
  atualizarMapaEPontoProximo(false);
  enviarParaPlanilha("salvarTrepidacao", novoEv);
}

function renderTabelaEventosSolo() {
  document.getElementById("total-trechos").innerText = String(trechosGravados.length);
  const tbody = document.querySelector("#tabela-eventos-solo tbody");
  tbody.innerHTML = "";
  trechosGravados.slice(0, 12).forEach(ev => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escaparHTML(ev.hora || "--")}</td>
      <td>${escaparHTML(ev.evento || "Registro")}</td>
      <td>${escaparHTML(ev.detalhe || "--")}</td>
      <td>${escaparHTML(ev.coordsTexto || `${userLat.toFixed(4)}, ${userLng.toFixed(4)}`)}</td>
    `;
    tbody.appendChild(tr);
  });
}

// ==================== ABA 3: TEMPERATURAS & ENERGIA ====================
async function conectarArduinoSerial() {
  if (!("serial" in navigator)) {
    alert("Use Chrome ou Edge no computador com cabo USB para ler o Arduino.");
    return;
  }
  try {
    const porta = await navigator.serial.requestPort();
    await porta.open({ baudRate: 9600 });
    falar("Arduino conectado.");
    const decoder = new TextDecoderStream();
    porta.readable.pipeTo(decoder.writable);
    const reader = decoder.readable.getReader();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const linhas = buffer.split("\n");
      buffer = linhas.pop();
      for (const linha of linhas) {
        const m = linha.trim().match(/-?\d+(\.\d+)?/);
        if (m) {
          document.getElementById("temp-caixa-com").value = parseFloat(m[0]).toFixed(1);
        }
      }
    }
  } catch (e) {
    msg("status-temp", "⚠️ Conexão serial encerrada ou cancelada.");
  }
}

async function salvarTemperatura() {
  if (!exigirSenhaVerificada("status-temp")) return;

  const registro = {
    equipe: document.getElementById("temp-equipe").value.trim() || usuarioVerificado.nome,
    caixaSem: normalizarNumero(document.getElementById("temp-caixa-sem").value) || 0,
    caixaCom: normalizarNumero(document.getElementById("temp-caixa-com").value) || 0,
    aguaIni: normalizarNumero(document.getElementById("temp-agua-inicial").value) || 0,
    aguaFim: normalizarNumero(document.getElementById("temp-agua-final").value) || 0,
    massaKg: normalizarNumero(document.getElementById("temp-massa-kg").value) || 0
  };

  registrosTemperatura.push(registro);
  salvarLocal(STORAGE_KEYS.TEMPERATURAS, registrosTemperatura);
  renderTabelaTemperaturas();
  await enviarParaPlanilha("salvarTemperatura", registro);

  msg("status-temp", "✅ Temperaturas gravadas na tabela separada de temperatura.");
  falar("Temperaturas salvas na tabela.");
}

function renderTabelaTemperaturas() {
  const tbody = document.querySelector("#tabela-temperaturas tbody");
  tbody.innerHTML = "";
  registrosTemperatura.forEach(r => {
    const diffCaixa = (r.caixaCom - r.caixaSem).toFixed(1);
    const deltaTAgua = r.aguaFim - r.aguaIni;
    const calorQ = (r.massaKg * 1 * deltaTAgua).toFixed(1);
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escaparHTML(r.equipe)}</td>
      <td>${r.caixaSem.toFixed(1)} °C</td>
      <td>${r.caixaCom.toFixed(1)} °C</td>
      <td>${diffCaixa} °C</td>
      <td>${r.aguaIni.toFixed(1)} → ${r.aguaFim.toFixed(1)} °C</td>
      <td>${calorQ} kcal</td>
    `;
    tbody.appendChild(tr);
  });
}

function lerResumoTemperatura() {
  const sem = document.getElementById("temp-caixa-sem").value;
  const com = document.getElementById("temp-caixa-com").value;
  const tf = document.getElementById("temp-agua-final").value;
  falar(`Caixa sem proteção: ${sem} graus. Caixa com proteção: ${com} graus. Água aquecida: ${tf} graus.`);
}

async function buscarTarifaAutomatica() {
  await sincronizarTudoDaPlanilha(true);
  const tarifa = normalizarNumero(document.getElementById("tarifa-kwh").value) || 0.85;
  recalcularEnergiaETabela();
  falar(`Tarifa de energia atualizada para ${tarifa.toFixed(2).replace(".", ",")} reais por quilowatt-hora.`);
}

async function adicionarAparelhoEnergia() {
  const nome = document.getElementById("aparelho-nome").value;
  const potenciaW = normalizarNumero(document.getElementById("aparelho-potencia").value) || 0;
  const pessoas = Math.max(1, normalizarNumero(document.getElementById("aparelho-pessoas").value) || 1);
  const minutosDia = Math.max(1, normalizarNumero(document.getElementById("aparelho-minutos").value) || 1);

  const item = { nome, potenciaW, pessoas, minutosDia };
  aparelhosEnergia.push(item);
  salvarLocal(STORAGE_KEYS.ENERGIA, aparelhosEnergia);
  recalcularEnergiaETabela();
  await enviarParaPlanilha("salvarEnergia", item);
  falar(`${nome} adicionado ao cálculo mensal de energia.`);
}

function recalcularEnergiaETabela() {
  const tarifa = normalizarNumero(document.getElementById("tarifa-kwh").value) || 0.85;
  const percEconomia = Math.max(0, Math.min(100, normalizarNumero(document.getElementById("perc-economia-solar").value) || 0));

  const tbody = document.querySelector("#tabela-energia tbody");
  tbody.innerHTML = "";

  let somaDiarioKwh = 0;
  let somaMensalKwh = 0;
  let somaGastoRs = 0;
  let somaEconomiaRs = 0;

  aparelhosEnergia.forEach(ap => {
    const diarioKwh = (ap.potenciaW / 1000) * ((ap.pessoas * ap.minutosDia) / 60);
    const mensalKwh = diarioKwh * 30;
    const gastoMensalRs = mensalKwh * tarifa;
    const economiaSolarRs = gastoMensalRs * (percEconomia / 100);

    somaDiarioKwh += diarioKwh;
    somaMensalKwh += mensalKwh;
    somaGastoRs += gastoMensalRs;
    somaEconomiaRs += economiaSolarRs;

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escaparHTML(ap.nome)}</td>
      <td>${ap.potenciaW} W</td>
      <td>${ap.pessoas}</td>
      <td>${ap.minutosDia} min</td>
      <td>${diarioKwh.toFixed(2)} kWh</td>
      <td>${mensalKwh.toFixed(1)} kWh</td>
      <td>R$ ${gastoMensalRs.toFixed(2)}</td>
      <td>R$ ${economiaSolarRs.toFixed(2)}</td>
    `;
    tbody.appendChild(tr);
  });

  document.getElementById("total-diario-kwh").innerText = `${somaDiarioKwh.toFixed(2)} kWh`;
  document.getElementById("total-mensal-kwh").innerText = `${somaMensalKwh.toFixed(1)} kWh`;
  document.getElementById("total-mensal-rs").innerText = `R$ ${somaGastoRs.toFixed(2)}`;
  document.getElementById("total-economia-rs").innerText = `R$ ${somaEconomiaRs.toFixed(2)}`;

  desenharGraficoEnergia(somaGastoRs, somaEconomiaRs);
}

function desenharGraficoEnergia(gastoTotal = 0, economiaTotal = 0) {
  const canvas = document.getElementById("grafico-energia");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0a0a0a";
  ctx.fillRect(0, 0, w, h);

  const maxVal = Math.max(gastoTotal, economiaTotal, 10);
  const baseY = h - 55;
  const maxBarH = h - 105;

  ctx.strokeStyle = "#888888";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(60, baseY);
  ctx.lineTo(w - 40, baseY);
  ctx.stroke();

  const barras = [
    { label: "Consumo Mensal (R$)", valor: gastoTotal, cor: "#FF9900", x: 150 },
    { label: "Economia Térmica Solar (R$)", valor: economiaTotal, cor: "#CCFF00", x: 430 }
  ];

  barras.forEach(b => {
    const altura = (b.valor / maxVal) * maxBarH;
    const y = baseY - altura;

    ctx.fillStyle = b.cor;
    ctx.fillRect(b.x, y, 130, altura);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 15px Arial";
    ctx.fillText(`R$ ${b.valor.toFixed(2)}`, b.x + 12, Math.max(24, y - 8));

    ctx.fillStyle = "#FFFF00";
    ctx.font = "14px Arial";
    ctx.fillText(b.label, b.x - 10, baseY + 24);
  });
}

// ==================== ABA 4: OBJETOS RA ====================
async function adicionarObjetoRA() {
  const nome = document.getElementById("obj-nome").value.trim();
  const alerta = document.getElementById("obj-cor-alerta").value.trim();
  if (!nome || !alerta) {
    alert("Preencha o nome do objeto e o texto de alerta.");
    return;
  }
  const item = { nome, alerta, origem: "Cadastro / Planilha" };
  objetosRA.push(item);
  salvarLocal(STORAGE_KEYS.OBJETOS, objetosRA);
  renderTabelaObjetos();
  await enviarParaPlanilha("salvarObjetoRA", item);
  document.getElementById("obj-nome").value = "";
  document.getElementById("obj-cor-alerta").value = "";
  falar(`Objeto ${nome} cadastrado.`);
}

function restaurarObjetosPadrao() {
  localStorage.removeItem(STORAGE_KEYS.OBJETOS);
  objetosRA = [
    { nome: "Sinaleiro Vermelho", alerta: "Sinal vermelho: pare e aguarde antes de atravessar.", origem: "Lista Pronta" },
    { nome: "Sinaleiro Amarelo", alerta: "Sinal amarelo: atenção, o sinal vai fechar.", origem: "Lista Pronta" },
    { nome: "Sinaleiro Verde", alerta: "Sinal verde: passagem liberada com atenção.", origem: "Lista Pronta" },
    { nome: "Carro", alerta: "Veículo detectado à frente: mantenha distância segura.", origem: "Lista Pronta" },
    { nome: "Porta", alerta: "Porta identificada à frente.", origem: "Lista Pronta" },
    { nome: "Piso Tátil / Calçada", alerta: "Faixa ou piso tátil detectado: siga a linha guia.", origem: "Lista Pronta" },
    { nome: "Buraco / Desnível", alerta: "Atenção: irregularidade ou buraco no solo.", origem: "Lista Pronta" }
  ];
  salvarLocal(STORAGE_KEYS.OBJETOS, objetosRA);
  renderTabelaObjetos();
}

function renderTabelaObjetos() {
  const tbody = document.querySelector("#tabela-objetos tbody");
  tbody.innerHTML = "";
  objetosRA.forEach(o => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escaparHTML(o.nome)}</td>
      <td>${escaparHTML(o.alerta)}</td>
      <td>${escaparHTML(o.origem || "Lista")}</td>
    `;
    tbody.appendChild(tr);
  });
}

// ==================== INTEGRAÇÃO PLANILHA GOOGLE ====================
async function enviarParaPlanilha(action, payload) {
  if (!URL_PLANILHA_API.startsWith("http")) return;
  try {
    await fetch(URL_PLANILHA_API, {
      method: "POST",
      mode: "no-cors",
      body: JSON.stringify({ action, payload })
    });
  } catch (e) {
    console.warn("Envio à planilha indisponível no momento; mantido localmente.", e);
  }
}

async function sincronizarSenhas(silencioso = false) {
  if (!URL_PLANILHA_API.startsWith("http")) return;
  try {
    const res = await fetch(`${URL_PLANILHA_API}?tipo=operadores`);
    const data = await res.json();
    if (Array.isArray(data.operadores) && data.operadores.length > 0) {
      data.operadores.forEach(op => {
        if (op.senhaHash && !operadoresCadastrados.some(x => x.senhaHash === op.senhaHash)) {
          operadoresCadastrados.push(op);
        }
      });
      salvarLocal(STORAGE_KEYS.OPERADORES, operadoresCadastrados);
      renderTabelaOperadores();
      if (!silencioso) msg("status-senha", "✅ Operadores sincronizados da planilha.");
    }
  } catch (e) {
    // Mantém dados locais
  }
}

async function sincronizarTudoDaPlanilha(atualizarTarifa = false) {
  if (!URL_PLANILHA_API.startsWith("http")) return;
  try {
    const res = await fetch(`${URL_PLANILHA_API}?tipo=tudo`);
    const data = await res.json();
    if (Array.isArray(data.operadores) && data.operadores.length > 0) {
      data.operadores.forEach(op => {
        if (op.senhaHash && !operadoresCadastrados.some(x => x.senhaHash === op.senhaHash)) {
          operadoresCadastrados.push(op);
        }
      });
      salvarLocal(STORAGE_KEYS.OPERADORES, operadoresCadastrados);
      renderTabelaOperadores();
    }
    if (Array.isArray(data.coletas) && data.coletas.length > 0) {
      pontosColeta = data.coletas;
      salvarLocal(STORAGE_KEYS.COLETAS, pontosColeta);
      atualizarMapaEPontoProximo(false);
    }
    if (Array.isArray(data.temperaturas) && data.temperaturas.length > 0) {
      registrosTemperatura = data.temperaturas;
      salvarLocal(STORAGE_KEYS.TEMPERATURAS, registrosTemperatura);
      renderTabelaTemperaturas();
    }
    if (Array.isArray(data.objetos) && data.objetos.length > 0) {
      objetosRA = data.objetos;
      salvarLocal(STORAGE_KEYS.OBJETOS, objetosRA);
      renderTabelaObjetos();
    }
    if (Array.isArray(data.trepidacoes) && data.trepidacoes.length > 0) {
      const normalizadas = data.trepidacoes.map(t => {
        const lat = normalizarNumero(t.lat);
        const lng = normalizarNumero(t.lng);
        return {
          hora: t.hora || "--",
          evento: t.evento || "Trepidação",
          detalhe: t.detalhe || "--",
          lat: coordsValidas(lat, lng) ? lat : userLat,
          lng: coordsValidas(lat, lng) ? lng : userLng,
          coordsTexto: coordsValidas(lat, lng) ? `${lat.toFixed(5)}, ${lng.toFixed(5)}` : `${userLat.toFixed(5)}, ${userLng.toFixed(5)}`,
          label: `${t.evento || "Trepidação"}: ${t.detalhe || "--"}`,
          coords: []
        };
      });
      trechosGravados = normalizadas.slice(0, 50);
      salvarLocal(STORAGE_KEYS.TRECHOS, trechosGravados);
      renderTabelaEventosSolo();
      atualizarMapaEPontoProximo(false);
    }
    if (atualizarTarifa && data.tarifaKwh) {
      document.getElementById("tarifa-kwh").value = data.tarifaKwh;
    }
  } catch (e) {
    // Modo local ativo
  }
}

function msg(id, texto) {
  const el = document.getElementById(id);
  if (el) el.innerText = texto;
}

function escaparHTML(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
