(canvas) => {
  const size = 512;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const sea = ctx.createLinearGradient(0, 0, 0, size);
  sea.addColorStop(0, '#16264b');
  sea.addColorStop(.54, '#0f4761');
  sea.addColorStop(1, '#091322');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, size, size);

  const sun = ctx.createLinearGradient(0, 68, 0, 290);
  sun.addColorStop(0, '#ffc978');
  sun.addColorStop(1, '#fa6343');
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(285, 183, 110, Math.PI, 0);
  ctx.lineTo(395, 230);
  ctx.lineTo(175, 230);
  ctx.closePath();
  ctx.fill();

  ctx.lineWidth = 6;
  ctx.strokeStyle = '#17425a';
  for (const y of [187, 204, 221]) {
    ctx.beginPath();
    ctx.moveTo(160, y);
    ctx.lineTo(410, y);
    ctx.stroke();
  }

  function polygon(fill, points) {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = '#468294';
  ctx.lineWidth = 4;
  for (const [x, y, length] of [[50,230,92],[8,250,146],[28,275,78],[414,247,75],[438,273,48],[18,376,101],[380,347,118],[388,377,86]]) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x+length, y);
    ctx.stroke();
  }
  // The sweeping road and its two bright edges remain distinct at TV tile size.
  ctx.beginPath();
  ctx.moveTo(287,236);
  ctx.bezierCurveTo(409,283,368,361,223,419);
  ctx.lineTo(44,512);
  ctx.lineTo(268,512);
  ctx.bezierCurveTo(455,398,474,304,313,236);
  ctx.closePath();
  ctx.fillStyle = '#101a2b';
  ctx.fill();
  ctx.strokeStyle = '#5cdded';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(313,236);
  ctx.bezierCurveTo(474,304,455,398,268,512);
  ctx.stroke();
  ctx.strokeStyle = '#ff7952';
  ctx.beginPath();
  ctx.moveTo(287,236);
  ctx.bezierCurveTo(409,283,368,361,223,419);
  ctx.lineTo(44,512);
  ctx.stroke();

  // Original racing coupe mark.
  polygon('#091321', [[82,298],[128,273],[169,225],[202,209],[317,209],[354,224],[393,273],
    [431,297],[434,369],[414,393],[375,393],[362,375],[149,375],[136,393],[99,393],[82,371]]);
  polygon('#ff7450', [[99,303],[148,279],[184,233],[209,222],[309,222],[337,233],[378,280],
    [414,305],[419,348],[398,367],[112,367],[97,348]]);
  polygon('#162a42', [[156,277],[190,242],[210,235],[306,235],[330,243],[367,277],[319,286],[199,286]]);
  polygon('#51829b', [[190,242],[210,235],[306,235],[330,243],[347,259],[175,259]]);
  polygon('#ffc583', [[148,285],[197,294],[318,294],[378,284],[403,302],[358,308],[152,309],[108,301]]);
  polygon('#121b2b', [[145,320],[194,325],[326,325],[371,320],[359,350],[153,350]]);
  polygon('#e6faff', [[105,306],[136,313],[177,316],[158,335],[111,327]]);
  polygon('#e6faff', [[339,316],[383,313],[413,306],[407,327],[358,335]]);
  polygon('#6dddeb', [[114,327],[156,333],[148,340],[116,335]]);
  polygon('#6dddeb', [[360,333],[405,327],[401,335],[368,340]]);
}
