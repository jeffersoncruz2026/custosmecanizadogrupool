// Leitura e gravação de arquivos Excel no navegador.
import * as XLSX from "xlsx";

export async function lerPlanilha(arquivo: File): Promise<unknown[][]> {
  const wb = XLSX.read(await arquivo.arrayBuffer(), { type: "array" });
  const nome = wb.SheetNames[0];
  const aba = nome ? wb.Sheets[nome] : undefined;
  if (!aba) throw new Error("O arquivo não tem nenhuma aba.");
  return XLSX.utils.sheet_to_json<unknown[]>(aba, { header: 1, raw: true, defval: null });
}

export function baixarExcel(nomeArquivo: string, abas: { nome: string; linhas: (string | number | null)[][] }[]) {
  const wb = XLSX.utils.book_new();
  for (const aba of abas) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aba.linhas), aba.nome.slice(0, 31));
  }
  const dados = XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  const blob = new Blob([dados], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
