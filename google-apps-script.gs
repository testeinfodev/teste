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
  const sOp = getOrCreateSheet(ss, "Operadores", ["Data", "Nome", "CPF", "Email", "Telefone", "Entropia", "SenhaHashSHA256"]);
  const sColetas = getOrCreateSheet(ss, "Coletas", ["Data", "Material", "Ponto", "Kg", "Lat", "Lng", "Equipe", "Telefone"]);
  const sTemp = getOrCreateSheet(ss, "Temperaturas", ["Data", "Equipe", "CaixaSem", "CaixaCom", "AguaIni", "AguaFim", "MassaKg"]);
  const sObj = getOrCreateSheet(ss, "ObjetosRA", ["Data", "Nome", "Alerta", "Origem"]);
  const sTrep = getOrCreateSheet(ss, "TrepidacoesMapa", ["Data", "Hora", "Evento", "Detalhe", "Lat", "Lng"]);
  const sCfg = getOrCreateSheet(ss, "Config", ["Chave", "Valor"]);

  const operadores = sOp.getDataRange().getValues().slice(1).map(r => ({
    nome: r[1], cpf: String(r[2]), email: r[3], telefone: String(r[4]), entropia: r[5], senhaHash: String(r[6])
  })).filter(x => x.senhaHash);

  const coletas = sColetas.getDataRange().getValues().slice(1).map(r => ({
    material: r[1], ponto: r[2], kg: r[3], lat: r[4], lng: r[5], equipe: r[6], telefone: String(r[7] || "")
  })).filter(x => x.ponto);

  const temperaturas = sTemp.getDataRange().getValues().slice(1).map(r => ({
    equipe: r[1], caixaSem: Number(r[2]), caixaCom: Number(r[3]), aguaIni: Number(r[4]), aguaFim: Number(r[5]), massaKg: Number(r[6])
  })).filter(x => x.equipe);

  const objetos = sObj.getDataRange().getValues().slice(1).map(r => ({
    nome: r[1], alerta: r[2], origem: r[3] || "Planilha"
  })).filter(x => x.nome);

  const trepidacoes = sTrep.getDataRange().getValues().slice(1).map(r => ({
    hora: r[1], evento: r[2], detalhe: r[3], lat: Number(r[4]), lng: Number(r[5])
  })).filter(x => x.evento);

  let tarifaKwh = 0.85;
  sCfg.getDataRange().getValues().slice(1).forEach(r => {
    if (String(r[0]).toLowerCase() === "tarifa_kwh" && Number(r[1]) > 0) {
      tarifaKwh = Number(r[1]);
    }
  });

  return ContentService
    .createTextOutput(JSON.stringify({ operadores, coletas, temperaturas, objetos, trepidacoes, tarifaKwh }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const body = JSON.parse(e.postData.contents || "{}");
  const action = body.action;
  const p = body.payload || {};
  const agora = new Date();
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  if (action === "cadastrarOperador") {
    const sheet = getOrCreateSheet(ss, "Operadores", ["Data", "Nome", "CPF", "Email", "Telefone", "Entropia", "SenhaHashSHA256"]);
    sheet.appendRow([agora, p.nome, p.cpf, p.email, p.telefone, p.entropia, String(p.senhaHash)]);
  } else if (action === "salvarColeta") {
    const sheet = getOrCreateSheet(ss, "Coletas", ["Data", "Material", "Ponto", "Kg", "Lat", "Lng", "Equipe", "Telefone"]);
    sheet.appendRow([agora, p.material, p.ponto, p.kg, p.lat, p.lng, p.equipe, p.telefone || ""]);
  } else if (action === "salvarTemperatura") {
    const sheet = getOrCreateSheet(ss, "Temperaturas", ["Data", "Equipe", "CaixaSem", "CaixaCom", "AguaIni", "AguaFim", "MassaKg"]);
    sheet.appendRow([agora, p.equipe, p.caixaSem, p.caixaCom, p.aguaIni, p.aguaFim, p.massaKg]);
  } else if (action === "salvarEnergia") {
    const sheet = getOrCreateSheet(ss, "Energia", ["Data", "Nome", "PotenciaW", "Pessoas", "MinutosDia"]);
    sheet.appendRow([agora, p.nome, p.potenciaW, p.pessoas, p.minutosDia]);
  } else if (action === "salvarObjetoRA") {
    const sheet = getOrCreateSheet(ss, "ObjetosRA", ["Data", "Nome", "Alerta", "Origem"]);
    sheet.appendRow([agora, p.nome, p.alerta, "Planilha"]);
  } else if (action === "salvarTrepidacao") {
    const sheet = getOrCreateSheet(ss, "TrepidacoesMapa", ["Data", "Hora", "Evento", "Detalhe", "Lat", "Lng"]);
    sheet.appendRow([agora, p.hora, p.evento, p.detalhe, p.lat, p.lng]);
  }

  return ContentService
    .createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}
