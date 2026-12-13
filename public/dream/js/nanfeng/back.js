// This module is requested only when someone actually turns over their print.
export function reverse(plant) {
  const sheet = document.createElement('section');
  sheet.className = 'nf-flip';
  sheet.setAttribute('aria-label', '相片背面');
  sheet.innerHTML = `
    <i>相纸背面　 /　故事原型</i>
    <b>沃伦·巴菲特 × 查理·芒格</b>
    <p>两人年轻时都在巴菲特祖父的杂货铺干过活，直到 1959 年才认识。</p>
    <p>${plant ? '你一气之下买了厂。巴菲特也' : '你拿钱走了。巴菲特却'}因回购报价比约定低了 0.125 美元而继续买入，后来控股了那家纺织企业。</p>
    <p>芒格让搭档更看重生意本身的质量。他们收购喜诗糖果时看重的品牌价值，在这里成了一面回头客的合照墙。</p>
    <nav aria-label="查看人物与出处">
      <a href="/people/warren-buffett" target="_blank" rel="noopener">巴菲特的人生</a>
      <a href="/people/charlie-munger" target="_blank" rel="noopener">芒格的人生</a>
      <a href="https://www.berkshirehathaway.com/letters/2014ltr.pdf#page=23" target="_blank" rel="noopener noreferrer">原始股东信 ↗</a>
    </nav>`;
  return sheet;
}
