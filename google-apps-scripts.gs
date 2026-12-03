function getOrCreateSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
  }
  return sheet;
}

function doGet(e) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sSenhas = getOrCreateSheet(ss, "Senhas", ["Data", "Usuario", "Senha", "Entropia", "Origem"]);
  const sColetas = getOrCreateSheet(ss, "Coletas", ["Data", "Material", "Ponto", "Kg", "Lat", "Lng", "Equipe"]);
  const sTemp = getOrCreateSheet(ss, "Temperaturas", ["Data", "Equipe", "CaixaSem", "CaixaCom", "AguaIni", "AguaFim", "MassaKg"]);
  const sObj = getOrCreateSheet(ss, "ObjetosRA", ["Data", "Nome", "Alerta", "Origem"]);
  const sCfg = getOrCreateSheet(ss, "Config", ["Chave", "Valor"]);

  const senhas = sSenhas.getDataRange().getValues().slice(1).map(r => ({
    usuario: r[1], senha: String(r[2]), entropia: r[3], origem: r[4] || "Planilha"
  })).filter(x => x.senha);

  const coletas = sColetas.getDataRange().getValues().slice(1).map(r => ({
    material: r[1], ponto: r[2], kg: r[3], lat: r[4], lng: r[5], equipe: r[6]
  })).filter(x => x.ponto);

  const temperaturas = sTemp.getDataRange().getValues().slice(1).map(r => ({
    equipe: r[1], caixaSem: Number(r[2]), caixaCom: Number(r[3]), aguaIni: Number(r[4]), aguaFim: Number(r[5]), massaKg: Number(r[6])
  })).filter(x => x.equipe);

  const objetos = sObj.getDataRange().getValues().slice(1).map(r => ({
    nome: r[1], alerta: r[2], origem: r[3] || "Planilha"
  })).filter(x => x.nome);

  let tarifaKwh = 0.85;
  sCfg.getDataRange().getValues().slice(1).forEach(r => {
    if (String(r[0]).toLowerCase() === "tarifa_kwh" && Number(r[1]) > 0) {
      tarifaKwh = Number(r[1]);
    }
  });

  return ContentService
    .createTextOutput(JSON.stringify({ senhas, coletas, temperaturas, objetos, tarifaKwh }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const body = JSON.parse(e.postData.contents || "{}");
  const action = body.action;
  const p = body.payload || {};
  const agora = new Date();
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  if (action === "cadastrarSenha") {
    const sheet = getOrCreateSheet(ss, "Senhas", ["Data", "Usuario", "Senha", "Entropia", "Origem"]);
    sheet.appendRow([agora, p.usuario, String(p.senha), p.entropia, "Planilha"]);
  } else if (action === "salvarColeta") {
    const sheet = getOrCreateSheet(ss, "Coletas", ["Data", "Material", "Ponto", "Kg", "Lat", "Lng", "Equipe"]);
    sheet.appendRow([agora, p.material, p.ponto, p.kg, p.lat, p.lng, p.equipe]);
  } else if (action === "salvarTemperatura") {
    const sheet = getOrCreateSheet(ss, "Temperaturas", ["Data", "Equipe", "CaixaSem", "CaixaCom", "AguaIni", "AguaFim", "MassaKg"]);
    sheet.appendRow([agora, p.equipe, p.caixaSem, p.caixaCom, p.aguaIni, p.aguaFim, p.massaKg]);
  } else if (action === "salvarEnergia") {
    const sheet = getOrCreateSheet(ss, "Energia", ["Data", "Nome", "PotenciaW", "Pessoas", "MinutosDia"]);
    sheet.appendRow([agora, p.nome, p.potenciaW, p.pessoas, p.minutosDia]);
  } else if (action === "salvarObjetoRA") {
    const sheet = getOrCreateSheet(ss, "ObjetosRA", ["Data", "Nome", "Alerta", "Origem"]);
    sheet.appendRow([agora, p.nome, p.alerta, "Planilha"]);
  }

  return ContentService
    .createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}