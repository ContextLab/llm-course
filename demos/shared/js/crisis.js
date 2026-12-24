/** Messages about suicide or self-harm. No demo chatbot can help with these, so pages show where to find help instead of a reply. */
export const isCrisis = text => /\b(kill(ing)?|hurt(ing)?|harm(ing)?|cut(ting)?) (myself|my self)\b|\bsuicid(e|al)\b|\bend(ing)? (my life|it all)\b|\b(want to|wanna) (die|be dead)\b|\bbetter off dead\b/i.test(text.replace(/[\u2018\u2019]/g, "'"));
