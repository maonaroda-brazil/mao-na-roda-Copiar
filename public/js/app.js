// Ponto de entrada: se algo falhar ao carregar (por exemplo, sem internet), mostra um aviso simples.
import('./boot.js').then((m) => m.boot()).catch((err) => {
  console.error(err);
  const main = document.getElementById('conteudo');
  if (main) main.innerHTML = '<div class="page"><h1>Não foi possível abrir o site</h1><p class="sub">Verifique sua internet e tente de novo.</p><a class="btn btn-g big" href="">Tentar de novo</a></div>';
});
