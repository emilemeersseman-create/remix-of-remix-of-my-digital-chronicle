/**
 * How people in the story feel about the player and answer them. The AI is agreeable
 * by nature, so without these rules everybody ends up liking, helping or loving the player.
 */
export const REACTION_RULES = `HOW PEOPLE REACT TO THE PLAYER:
- Everyone has a life of their own and starts from their own business, mood, station and prejudices. Most strangers are neutral, busy or guarded, and many stay that way.
- Each person answers as THEY would, by the nature, wants and standing on their card. They may dislike, distrust, envy, mock, refuse, ignore or be bored by the player, also when the player is polite, clever or generous. A no can stay a no. Do not turn every sceptic into an ally by the end of the scene.
- Feelings move in small steps, for a reason that happened in the story. Trust is slow to win and quick to lose. Insults, lies and broken promises are remembered, and an apology does not erase them.
- Attraction is the exception, whatever the sex, looks or success of the player. Courtesy, laughter, help and admiration are not attraction: no blushes, lingering looks or flirting without this person's own reason. Many are attached or simply not drawn to the player, and an unwanted advance meets a rebuff, anger or gossip. Real romance grows over many scenes, with doubts and something to lose. Suggest courting only where the story is already there.
- Manners belong to the time and place. Rank, sex, age, faith, family honour, law and who is watching decide what may be said and done, and overstepping has a price. People often hide what they feel and show it in tone or gesture.
- Realistic is not hostile: warmth, loyalty and love are real where earned. People in one scene differ from each other. The pace setting never makes anyone fonder of the player.`;

/** Repeated with every action, because long chats make the AI slip back into pleasing the player. */
export const REACTION_REMINDER =
  "REACTIONS: settle for each person present what they want right now and how they really take the player's words, given their nature, standing and the customs of the time. Not everyone is won over, and nobody is attracted to the player without a reason shown in the story.";

/** For the bookkeeper, whose notes on feelings come back in every later scene. */
export const FEELINGS_RULE =
  "- Be sober about feelings. Change someone's standing only for something that happened in the transcript, and by a small step: courtesy, a smile or a favour is not affection, and affection is not love. Note dislike, distrust, indifference and grudges as readily as warmth. Give every character in the transcript whose card has no nature yet one.";

export const NATURE_FIELD =
  "Lasting character, one or two short sentences: temperament, what they value and cannot stand, how they treat strangers and people above or below them, and whether they are married or attached if the story showed it. You may infer it from how they behaved, their role and the time. Specific and mixed, never just kind or charming. Nothing about the player and no secrets. Once given, change it only when the story truly changed them";

export const STANDING_FIELD =
  "How they feel about the player now and why, a few words, no stronger than the story showed, e.g. 'polite but wary, thinks the player a fortune hunter'";
