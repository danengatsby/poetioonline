'use strict';
const sets = require('./assessments');
const { randomInt } = require('node:crypto');
function shuffle(values) {
  const a = values.slice();
  for (let n = a.length - 1; n > 0; n--) {
    const j = randomInt(n + 1);
    [a[n], a[j]] = [a[j], a[n]];
  }
  return a;
}
module.exports = ({ db, q1, qa, run, needUser, route, today, HttpError, limit }) => {
  db.exec(`CREATE TABLE IF NOT EXISTS daily_quizzes(
 user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,day TEXT NOT NULL,topic TEXT NOT NULL,
 questions TEXT NOT NULL,step INTEGER NOT NULL DEFAULT 0,score INTEGER NOT NULL DEFAULT 0,done INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(user_id,day))`);
  function current(id) {
    return q1('SELECT * FROM daily_quizzes WHERE user_id=? AND day=?', id, today());
  }
  const leaderboard = () =>
    qa(
      `SELECT u.slug,u.pen_name,sum(g.score) points,count(*) games FROM daily_quizzes g JOIN users u ON g.user_id=u.id WHERE u.banned=0 AND u.hide_dir=0 AND g.done=1 AND g.day>=date(?,'-6 days') GROUP BY u.id ORDER BY points DESC,games ASC,u.id LIMIT 100`,
      today(),
    );
  route('GET', '/api/quiz/leaderboard', () => ({ chart: leaderboard() }));
  function view(ctx) {
    const u = needUser(ctx),
      r = current(u.id),
      i = ctx.ui === 'ro' ? 0 : 1;
    const chart = leaderboard();
    const totals = q1(
      'SELECT count(*) games,coalesce(sum(score),0) points,coalesce(sum(score=json_array_length(questions)),0) perfect FROM daily_quizzes WHERE done=1 AND user_id=?',
      u.id,
    );
    const data = { day: today(), chart, totals, topics: sets.map((x) => [x[0], x[1 + i]]) };
    if (r) {
      const deck = JSON.parse(r.questions),
        set = sets.find((x) => x[0] === r.topic);
      data.game = { topic: set[1 + i], at: r.step, score: r.score, count: deck.length, done: !!r.done };
      if (!r.done) {
        const [index, order] = deck[r.step],
          question = set[5][index];
        Object.assign(data.game, {
          question: question[i],
          answers: order.map((k) => question[2 + i].split('|')[k]),
        });
      }
    }
    return data;
  }
  route('GET', '/api/me/quiz', view);
  route('POST', '/api/me/quiz', (ctx) => {
    const u = needUser(ctx),
      r = current(u.id),
      b = ctx.body;
    limit('quiz:' + u.id, 90, 60000);
    if (!r) {
      const set = sets.find((x) => x[0] === b.topic);
      if (!set || ![5, 10].includes(b.count)) throw new HttpError(400, 'Choose a quiz.');
      const questions = shuffle(set[5].map((x, i) => [i, shuffle([0, 1, 2])])).slice(0, b.count);
      run(
        'INSERT INTO daily_quizzes(user_id,day,topic,questions) VALUES(?,?,?,?)',
        u.id,
        today(),
        b.topic,
        JSON.stringify(questions),
      );
      return view(ctx);
    }
    if (r.done || b.day !== r.day || b.step !== r.step || ![0, 1, 2].includes(b.answer))
      throw new HttpError(409, 'Refresh your quiz.');
    const deck = JSON.parse(r.questions),
      [index, order] = deck[r.step],
      q = sets.find((x) => x[0] === r.topic)[5][index],
      correct = order[b.answer] === q[4];
    run(
      'UPDATE daily_quizzes SET score=score+?,step=step+1,done=? WHERE user_id=? AND day=?',
      +correct,
      +(r.step + 1 === deck.length),
      u.id,
      r.day,
    );
    return { ...view(ctx), correct, why: q[ctx.ui === 'ro' ? 5 : 6] };
  });
};
