// Damage exactly one card. The next request must still target the same topic.
export function malformedItemOptions(slot) {
  let index = 0;
  return {transformOutput(output) {
    if (output.status === 'grounded' && index++ === slot) output.title = 123;
    return output;
  }};
}

export function truncatedSlotOptions(slot) {
  let index = 0;
  return {responseText(output) {
    if (output.status === 'grounded' && index++ === slot) return '{"status":"grounded","title":"unfinished';
  }};
}

export function assertSlotRecovery(h, {slot, state, result, published}) {
  const {assert} = h;
  assert.equal(result.completedCount, 7);
  assert.equal(result.partial, false);
  assert.equal(h.geminiCallCount(state), 8);
  const paths = state.groundingPrompts.map(prompt => JSON.parse(prompt.split('Topic path: ')[1].split('\n')[0]).data);
  assert.deepEqual(paths.splice(slot, 1)[0], paths[slot]);
  assert.deepEqual(published.map(event=>event.slot), [0,1,2,3,4,5,6]);
  assert.deepEqual(published.map(event=>event.card.topicPath), paths);
  assert.equal(new Set(published.map(event=>event.card.id)).size,7,'publish each card once');
  assert.deepEqual(result.cards,published.map(event=>event.card),'keep previously published cards unchanged');
}
