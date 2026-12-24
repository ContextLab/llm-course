/**
 * Sentences written for this demo, with the label a careful reader would probably give.
 * "neutral" covers both "no opinion" and "good and bad in equal measure".
 */
export const TRICKY = [
    ['Plain opinion', 'positive', 'I love this movie, it is wonderful.'],
    ['Plain opinion', 'positive', 'The staff were kind and the room was beautiful.'],
    ['Plain opinion', 'positive', 'A funny, moving film with a great cast.'],
    ['Plain opinion', 'negative', 'This is the worst experience I have ever had.'],
    ['Plain opinion', 'negative', 'The food was awful and the waiter was rude.'],
    ['Plain opinion', 'negative', 'A boring, stupid waste of two hours.'],

    ['Negation', 'negative', 'The movie was not good.'],
    ['Negation', 'positive', 'This movie is not bad at all.'],
    ['Negation', 'positive', "There was nothing I didn't like."],
    ['Negation', 'negative', 'Nobody in the audience laughed or enjoyed it.'],
    ['Negation', 'negative', 'I expected a good story and never got one.'],
    ['Negation', 'negative', 'I would not say that the acting was in any way good.'],

    ['Sarcasm', 'negative', 'Oh great, another Monday meeting.'],
    ['Sarcasm', 'negative', "This is the best movie I've ever fallen asleep to."],
    ['Sarcasm', 'negative', 'I just love waiting two hours on hold.'],
    ['Sarcasm', 'negative', 'Wow, the printer is jammed again. Fantastic.'],
    ['Sarcasm', 'negative', 'Thanks a lot for ruining my weekend.'],
    ['Sarcasm', 'negative', 'What a perfect way to lose all my files.'],

    ['Changes direction', 'negative', 'I really wanted to love it, but it was dull.'],
    ['Changes direction', 'negative', 'With such brilliant actors, it should have been much better.'],
    ['Changes direction', 'positive', 'I was sure I would hate it, and I was so wrong.'],
    ['Changes direction', 'positive', 'It starts slowly and then breaks your heart in the best way.'],
    ['Changes direction', 'positive', 'The hotel looks terrible from outside, but we loved every minute.'],

    ['Slang and idiom', 'positive', 'This movie is sick!'],
    ['Slang and idiom', 'positive', 'That concert was insane, my jaw hit the floor.'],
    ['Slang and idiom', 'positive', 'Her new album is fire 🔥'],
    ['Slang and idiom', 'negative', 'The sequel is hot garbage.'],
    ['Slang and idiom', 'negative', 'The plot went off the rails after ten minutes.'],

    ['No opinion', 'neutral', 'The package arrived on Tuesday.'],
    ['No opinion', 'neutral', 'The film is two hours long.'],
    ['No opinion', 'neutral', 'She studies cancer cells in Boston.'],
    ['No opinion', 'neutral', 'The meeting moved from room 302 to room 110.'],

    ['Good and bad', 'neutral', 'Great food but terrible service.'],
    ['Good and bad', 'neutral', 'Great camera, terrible battery life.'],
    ['Good and bad', 'neutral', "It's okay, I guess."],
    ['Good and bad', 'neutral', 'I loved the first half and hated the second half.']
].map(([group, label, text]) => ({ group, label, text }));
