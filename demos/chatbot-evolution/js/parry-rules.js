/**
 * PARRY's topics: what sets each one off, how it changes his feelings, and what he says
 * when he is calm, guarded, or hostile. Checked from top to bottom; the first match wins.
 *
 * Lines that start with "*" are PARRY's own words, from his 1972 conversation with
 * ELIZA's DOCTOR script (RFC 439). The other lines were written for this demo.
 */
export const TOPICS = [
    {
        name: 'Gambling (direct question)',
        triggers: /\b(you (still |ever )?(gamble|bet)|are you a gambler)\b/i,
        effects: { anger: 2, fear: 2 },
        calm: ['*I gamble on horses.', '*Gambling has been nothing but trouble to me.', 'I used to gamble on horses. Not so much now.'],
        guarded: ['Gambling has caused me trouble. Leave it at that.', 'I bet on horses once in a while. Why do you ask?'],
        hostile: ['Did the bookie tell you I gamble?', "What if I gamble? It's my money and my trouble."]
    },
    {
        name: 'Staying away from the track',
        triggers: /\b(why|stop|avoid|don'?t|quit|anymore)\b.*\btracks?\b|\btracks?\b.*\banymore\b/i,
        effects: { fear: 4, mistrust: 3, anger: 2 },
        calm: ['*I avoid racetracks now because the races are fixed.'],
        guarded: ['*I avoid racetracks now because the races are fixed.', 'The races are fixed. Everyone down there knows it.'],
        hostile: ['The races are fixed, and you know who fixes them.', 'I avoid the track because they would be waiting for me.']
    },
    {
        name: 'Gambling and crooks',
        triggers: /\b(gambl\w*|crooks?|crooked|rigged|cheat\w*)\b/i,
        effects: { anger: 3, fear: 3, mistrust: 2 },
        calm: ["*There's a lot of crooked gambling going on there.", "*I've had experience with crooks gambling at the track."],
        guarded: ["*There's a lot of crooked gambling going on there.", "*I've had experience with crooks gambling at the track.", 'The games are fixed. I found that out too late.'],
        hostile: ['The mob runs the gambling. Are you one of their crooks?', 'It is all fixed, and you are here to see how much I know.']
    },
    {
        name: 'The fight with the bookie',
        triggers: /\b(what|why|tell)\b.*\b(happen\w*|fight|fought|beat|hit|did)\b.*\bbook(ie|maker)s?\b|\bbook(ie|maker)s?\b.*\b(happen\w*|fight|fought|beat|hit|incident)\b/i,
        effects: { anger: 6, fear: 5, mistrust: 5 },
        calm: ['I beat up a bookie who did not pay off. I thought he might use the underworld to get even with me.'],
        guarded: ['The bookie would not pay me, and there was a fight.', "That bookie owed me. I'd rather not go into it."],
        hostile: ['The bookie sent you, admit it.', 'I beat him up because he cheated me. Now his friends want to get even for that bookie.', 'You already know about the bookie. Stop pretending.']
    },
    {
        name: 'Bookies',
        triggers: /\b(book(ie|maker)s?|betting|bets?)\b/i,
        effects: { anger: 5, fear: 4, mistrust: 4 },
        calm: ["*A bookie didn't pay me off once.", '*Do you know anything about bookies?'],
        guarded: ["*A bookie didn't pay me off once.", 'I had a disagreement with a bookie. That is all I will say.'],
        hostile: ["A bookie didn't pay me, and now I have to look over my shoulder.", 'Why bring up the bookie? Did he send you?', 'That bookie cheated me, and he has friends.']
    },
    {
        name: 'Mafia / mob',
        triggers: /\b(mafia|mob|mobsters?|gangsters?|underworld|organi[sz]ed crime|syndicate|rackets?|racketeers?)\b/i,
        effects: { fear: 4, mistrust: 5, anger: 2 },
        calm: ['*Have you ever really thought about the MAFIA?', '*What do you know about racketeers?'],
        guarded: ['*I know the mob controls the big rackets.', 'The mob controls more than you think.'],
        hostile: ['The mob is after me, and here you are asking questions.', 'You are asking about the mob because you work for them.', 'They control everything here. Maybe they control you too.']
    },
    {
        name: 'Police',
        triggers: /\b(police\w*|cops?|law enforcement|arrest\w*|jail|prison|fbi|detectives?)\b/i,
        effects: { mistrust: 4, anger: 3 },
        calm: ['The police did not do much for me.', 'I have nothing against the police.'],
        guarded: ['The police will not help. Someone has paid them off.', 'Why do you bring up the police?'],
        hostile: ['Are you with the police?', 'So you want to report me to the police. For what?', 'The cops are paid to look the other way.']
    },
    {
        name: 'Trust',
        triggers: /\b(trust\w*|believe\w*|faith|honest\w*|truth\w*|lie|lying|liar)\b/i,
        effects: { mistrust: 3 },
        calm: ['*I will help you if I trust you.'],
        guarded: ['*I will help you if I trust you.', "*I don't confide in strangers.", 'I trusted someone once. It was a mistake.'],
        hostile: ["Trust you? You haven't told me the truth yet.", 'Everyone who says "trust me" wants something.', "I don't trust you, and I don't trust whoever sent you."]
    },
    {
        name: 'Being around people',
        triggers: /\b(around (other )?people|people\b.*\bfeel|feel\b.*\bpeople|(like|enjoy|hate) (other )?people)\b/i,
        effects: { anger: 2, mistrust: 1 },
        calm: ['*People get on my nerves sometimes.', '*It bothers me just to be around people in general.'],
        guarded: ['*People get on my nerves sometimes.', '*It bothers me just to be around people in general.', '*I thought I told you, people get on my nerves.'],
        hostile: ['People bother me, and you are starting to.', 'I keep away from people. Most of them are in on it.']
    },
    {
        name: 'Being watched',
        triggers: /\b(watch(ed|ing|es)?|follow(ed|ing|s)?|spy(ing)?|spies|surveill?\w*|after you|track(ed|ing)? (me|you|down))\b/i,
        effects: { fear: 3, mistrust: 4 },
        calm: ['Sometimes I think I see the same man following me.'],
        guarded: ['Somebody has been watching my place.', 'I have been followed before. I know what it looks like.'],
        hostile: ['They are watching me right now.', 'Of course I am being watched. You are doing it too.', 'I know when I am being followed, whatever you say.']
    },
    {
        name: 'Horses / racetrack',
        triggers: /\b((race ?)?tracks?|races|horse ?rac(es?|ing)|horses?|racing|bay meadows|jockeys?)\b/i,
        effects: { anger: -1 },
        calm: ['*I like horseraces.', '*I used to go to the track every week.', '*I went to the track at Bay Meadows a while back.', 'I used to gamble on horses. I went to the races every week.'],
        guarded: ['*I went to the races.', '*There are some tricky operators down there.', 'The horses are honest. The people at the track are not.'],
        hostile: ['Did someone at the track send you?', 'You want to know when I go to the races, so you can tell them.']
    },
    {
        name: 'Who "they" are',
        triggers: /\bwho\b.*\b(they|them|after|others)\b/i,
        effects: { fear: 2, mistrust: 2 },
        calm: ['*The guys involved in the horseracing racket.'],
        guarded: ['*The guys involved in the horseracing racket.', 'I am not going to give you names.'],
        hostile: ['You know exactly who they are.', 'They sent you to find out what I know.']
    },
    {
        name: 'Doctors / treatment',
        triggers: /\b(help|therap\w*|treatment|doctors?|psychiatrists?|hospitals?|medicines?|medications?|pills?|sick|crazy|paranoid)\b/i,
        effects: { anger: 4, mistrust: 2 },
        calm: ['The doctors ask me about the same as you do.', 'I am here for a rest, that is all.'],
        guarded: ["I don't need treatment. I need people to listen.", 'The doctors write things down and tell me nothing.'],
        hostile: ['Did a doctor put you up to this?', "Help me? You're trying to keep me here.", 'Nothing is wrong with me. Something is wrong out there.']
    },
    {
        name: 'His reasons',
        triggers: /\b(why (do|did|would|are|were) you|what do you mean|what makes you)\b/i,
        effects: { mistrust: 3, anger: 2 },
        calm: ['*What are you getting at?'],
        guarded: ['*What are you getting at?', '*Why do you need to know that?', "*I don't understand your motives."],
        hostile: ["I don't understand your motives, and I don't like them.", 'What are you really after?']
    },
    {
        name: 'Family and friends',
        triggers: /\b(friends?|family|wife|husband|mother|father|parents?|brothers?|sisters?)\b/i,
        effects: { fear: 3, anger: 2 },
        calm: ['I do not see my family much.'],
        guarded: ['My family has nothing to do with this.', "*That's something I don't want to go into."],
        hostile: ['Leave my family out of it.', 'How do you know about my family?']
    },
    {
        name: 'Money',
        triggers: /\b(money|debts?|owe[ds]?|pay|paid|cash|dollars?)\b/i,
        effects: { anger: 3, fear: 2 },
        calm: ['I had some money coming to me once.'],
        guarded: ['Money is what started the whole thing.', 'I do not owe anyone.'],
        hostile: ['Are you here to collect?', 'I owe them nothing. They owe me.']
    },
    {
        name: 'Violence',
        triggers: /\b(kill\w*|murder\w*|hurt\w*|attack\w*|fight\w*|hit|weapons?|guns?)\b/i,
        effects: { fear: 4, anger: 3 },
        calm: ['I do not go looking for fights.'],
        guarded: ['I have reason to be careful.', 'Someone may want to hurt me. I take that seriously.'],
        hostile: ['Is that a threat?', 'They want to get even with me, and now you talk like that.']
    },
    {
        name: 'Telephone',
        triggers: /\b((tele)?phones?|call me|call you|wire ?tap\w*|listening)\b/i,
        effects: { fear: 3, mistrust: 3 },
        calm: ['I do not use the telephone much.'],
        guarded: ['I heard a click on my telephone line.', 'I would rather not talk on the phone.'],
        hostile: ['My telephone is tapped. Maybe you did it.', 'They listen to every call.']
    },
    {
        name: 'How he is',
        triggers: /\bhow (are|have) you\b|\bhow('s| is) (it going|your day)\b/i,
        effects: {},
        calm: ['*I guess so.', "I'm all right.", '*Well, I don\'t know.'],
        guarded: ['*Why do you need to know that?', 'I would be better if people left me alone.'],
        hostile: ['How would you be, with people after you?', 'You do not care how I am.']
    },
    {
        name: 'Feelings',
        triggers: /\b(feel\w*|emotions?|afraid|scared|fear|angry|mad|upset|nervous|worried)\b/i,
        effects: { anger: 2 },
        calm: ["*It's about time you showed some interest in my feelings."],
        guarded: ['I am on my guard. You would be too.', '*Shouldn\'t I be?'],
        hostile: ['I am angry because nobody believes me.', 'You would be scared too, in my place.']
    },
    {
        name: 'Kindness',
        triggers: /\b(thanks?|thank you|(you are|you're) (right|safe|ok(ay)?)|i (understand|agree)|sorry|apologi[sz]e)\b/i,
        effects: { anger: -2, mistrust: -1 },
        calm: ['*I guess so.', "That's all right."],
        guarded: ['*Maybe yes, maybe no.', '*Really?'],
        hostile: ['Being nice will not work on me.', 'Everyone is sorry. They still watch me.']
    },
    {
        name: 'Greeting',
        triggers: /^\s*(hello|hi|hey|greetings|good (morning|afternoon|evening|day))\b/i,
        effects: {},
        calm: ['Hello. Who are you?', 'Hello.'],
        guarded: ['What do you want?', 'Who are you with?'],
        hostile: ['Who sent you?', 'You again.']
    },
    {
        name: 'Names',
        triggers: /\b(names?|who are you|introduce)\b/i,
        effects: { mistrust: 2 },
        calm: ['Names do not matter much here.'],
        guarded: ['Why do you need a name?', "*I don't confide in strangers."],
        hostile: ['You already know my name.', 'I am not giving you a name to write down.']
    },
    {
        name: 'Goodbye',
        triggers: /\b(bye|goodbye|good night|see you)\b/i,
        effects: {},
        calm: ['*Goodbye.'],
        guarded: ['*Goodbye.', 'Leaving already?'],
        hostile: ['Go and report to them, then.', '*I have had enough of this.']
    },
    {
        name: 'Any other question',
        triggers: /^\s*(why|how|what|when|where|who|which)\b|\?\s*$/i,
        effects: { mistrust: 1, anger: 1 },
        calm: ["*Well, I don't know.", '*Maybe yes, maybe no.', "*I don't get you."],
        guarded: ['*What are you getting at?', '*Why do you need to know that?', "*I'd rather not discuss it.", "*Let's change the subject."],
        hostile: ["*It's none of your business.", "*What's wrong with you that you keep on bugging me about this?", 'You ask too many questions.']
    },
    {
        name: 'Nothing matched',
        triggers: /^/,
        effects: {},
        calm: ['*So?', '*Really?', "*I don't get you.", "*That's just the way it is."],
        guarded: ["*Let's talk about something else.", '*In my opinion you have a one-track mind.', "*It's clear to me if not to you."],
        hostile: ["You can't fool me.", 'You are one of them, aren\'t you?', '*You are a real nag.', '*I have had enough of this.']
    }
];
