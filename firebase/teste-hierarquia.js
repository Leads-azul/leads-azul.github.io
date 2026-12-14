// Testes da hierarquia comercial (só consulta). Rodar com: firebase emulators:exec --only firestore --project demo-portal "node teste-hierarquia.js"
const fs = require("fs");
const { initializeTestEnvironment, assertSucceeds, assertFails } = require("@firebase/rules-unit-testing");
let ok = 0, falhas = 0;
async function aceita(nome, fn) { try { await assertSucceeds(fn()); ok++; } catch (e) { falhas++; console.log("FALHOU (devia aceitar):", nome, "-", e.message); } }
async function nega(nome, fn) { try { await assertFails(fn()); ok++; } catch (e) { falhas++; console.log("FALHOU (devia negar):", nome, "-", e.message); } }
(async () => {
  const env = await initializeTestEnvironment({ projectId: "demo-portal", firestore: { rules: fs.readFileSync("firestore.rules", "utf8") } });
  const perfil = (nome, extra) => ({ nome, email: nome + "@voeazul.com.br", celular: "11999999999", papel: "representante", situacao: "aprovado", emailVerificado: false, siglaPrincipal: "", criadoEm: new Date(), ...extra });
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await db.doc("perfis/adm").set(perfil("adm", { papel: "admin", cargo: "Inside Sales" }));
    await db.doc("perfis/gg").set(perfil("gg", { cargo: "Executivo", nivel: "Gerente geral", regiao: null, siglaPrincipal: "EXGG" }));
    await db.doc("perfis/gr").set(perfil("gr", { cargo: "Executivo", nivel: "Gerente", regiao: "Sudeste", siglaPrincipal: "EXGR" }));
    await db.doc("perfis/co").set(perfil("co", { cargo: "Executivo", nivel: "Coordenador", regiao: "Sudeste", siglaPrincipal: "EXCO" }));
    await db.doc("perfis/cs").set(perfil("cs", { cargo: "Executivo", nivel: "Coordenador", siglaPrincipal: "EXCS" }));
    await db.doc("perfis/ex").set(perfil("ex", { cargo: "Executivo", nivel: "Executivo", regiao: "Sudeste", siglaPrincipal: "EXEX" }));
    await db.doc("perfis/fake").set(perfil("fake", { cargo: "Representante", nivel: "Gerente geral", regiao: "Sudeste", siglaPrincipal: "CPQ" }));
    await db.doc("perfis/pend").set(perfil("pend", { cargo: "Executivo", nivel: "Gerente geral", situacao: "pendente", siglaPrincipal: "EXPE" }));
    await db.doc("unidades/CPQ").set({ sigla: "CPQ", cidade_uf: "Campinas/SP", regiao: "Sudeste", pedidoAtual: "CPQ-1", gestores: ["ex"] });
    await db.doc("unidades/CWB").set({ sigla: "CWB", cidade_uf: "Curitiba/PR", regiao: "Sul", pedidoAtual: "CWB-1" });
    const ped = (sigla, regiao) => ({ sigla, regiao, cidade_uf: "x", solicitante: "r", solicitante_nome: "R", segmentos: ["A"], cidades: [], empresas: null, situacao: "Nova", previsao: "2026-12-18", leads: {}, liberada: false, travando: 0, alterado: null, criada_em: new Date() });
    await db.doc("pedidos/CPQ-1").set(ped("CPQ", "Sudeste"));
    await db.doc("pedidos/CWB-1").set(ped("CWB", "Sul"));
  });
  const fs_ = (uid) => env.authenticatedContext(uid, { email: uid + "@voeazul.com.br" }).firestore();
  const gg = fs_("gg"), gr = fs_("gr"), co = fs_("co"), cs = fs_("cs"), ex = fs_("ex"), fake = fs_("fake"), pend = fs_("pend"), adm = fs_("adm");

  await aceita("gerente geral lê pedido do Sudeste", () => gg.doc("pedidos/CPQ-1").get());
  await aceita("gerente geral lê pedido do Sul", () => gg.doc("pedidos/CWB-1").get());
  await aceita("gerente geral lista todos os pedidos", () => gg.collection("pedidos").get());
  await nega("gerente geral não muda pedido", () => gg.doc("pedidos/CWB-1").update({ situacao: "Em extração" }));
  await aceita("gerente regional lê pedido da regional dele", () => gr.doc("pedidos/CPQ-1").get());
  await nega("gerente regional não lê pedido de outra regional", () => gr.doc("pedidos/CWB-1").get());
  await aceita("gerente regional lista os pedidos da regional dele", () => gr.collection("pedidos").where("regiao", "==", "Sudeste").get());
  await nega("gerente regional não lista outra regional", () => gr.collection("pedidos").where("regiao", "==", "Sul").get());
  await nega("gerente regional não lista todos os pedidos", () => gr.collection("pedidos").get());
  await nega("gerente regional não muda pedido da regional", () => gr.doc("pedidos/CPQ-1").update({ situacao: "Em extração" }));
  await aceita("coordenador lê pedido da regional dele", () => co.doc("pedidos/CPQ-1").get());
  await nega("coordenador não lê pedido de outra regional", () => co.doc("pedidos/CWB-1").get());
  await nega("coordenador sem regional não lê pedidos", () => cs.doc("pedidos/CPQ-1").get());
  await aceita("executivo lê pedido da unidade ligada a ele", () => ex.doc("pedidos/CPQ-1").get());
  await nega("executivo não lê unidade que não é ligada a ele", () => ex.doc("pedidos/CWB-1").get());
  await nega("executivo não lista a regional inteira", () => ex.collection("pedidos").where("regiao", "==", "Sudeste").get());
  await nega("executivo não muda pedido da unidade ligada", () => ex.doc("pedidos/CPQ-1").update({ situacao: "Em extração" }));
  await nega("representante com nível de gerente geral (sem ser executivo) não lê outra unidade", () => fake.doc("pedidos/CWB-1").get());
  await nega("gerente geral ainda não aprovado não lê", () => pend.doc("pedidos/CWB-1").get());

  await aceita("administrador define gerente geral sem regional", () => adm.doc("perfis/cs").update({ nivel: "Gerente geral", regiao: null }));
  await aceita("administrador define gerente regional do Sul", () => adm.doc("perfis/cs").update({ nivel: "Gerente", regiao: "Sul" }));
  await nega("administrador não grava regional inventada", () => adm.doc("perfis/cs").update({ regiao: "Marte" }));
  await nega("administrador não grava nível inventado", () => adm.doc("perfis/cs").update({ nivel: "Diretor" }));
  await nega("a pessoa não muda o próprio nível", () => gr.doc("perfis/gr").update({ nivel: "Gerente geral" }));
  await nega("a pessoa não muda a própria regional", () => gr.doc("perfis/gr").update({ regiao: "Sul" }));
  await aceita("administrador liga executivos a uma unidade", () => adm.doc("unidades/CWB").update({ gestores: ["ex", "co"] }));
  await aceita("depois de ligado, o executivo lê o pedido da unidade", () => ex.doc("pedidos/CWB-1").get());
  await nega("executivo não se liga sozinho a uma unidade", () => ex.doc("unidades/CPQ").update({ gestores: ["ex", "gr"] }));
  await nega("unidade com mais de 6 pessoas acompanhando é bloqueada", () => adm.doc("unidades/CPQ").update({ gestores: ["a", "b", "c", "d", "e", "f", "g"] }));

  console.log(`\nHierarquia: ${ok} passaram, ${falhas} falharam.`);
  await env.cleanup();
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.log("ERRO", e); process.exit(1); });
