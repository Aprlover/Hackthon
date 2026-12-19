// Absolute seconds in the shipped MP4s. Leave the instrumental passages empty.
type Cue = [start: number, end: number, speaker: string, text: string, english: string]
export const filmCues: Record<'prologue' | 'finale', Cue[]> = {
  prologue: [
    [1.98, 2.89, '汐', '一场灾变，', 'A catastrophe'],
    [2.89, 5.12, '汐', '把原本完整的大陆撕成九块，', 'tore a single continent into nine pieces,'],
    [5.12, 6.34, '汐', '彼此断绝。', 'each cut off from the others.'],
    [7.04, 8.55, '汐', '明明桥已断裂，', 'The bridge was clearly broken,'],
    [8.55, 10.45, '汐', '旧系统却害怕空白，', 'but the old system feared leaving a blank.'],
    [10.45, 12.96, '汐', '把假答案涂成绿灯，谎报安全。', 'It gave a false answer a green light and declared it safe.'],
    [14.47, 16.02, '汐', '绝不信假答案！', 'I refuse to believe a false answer!'],
    [16.38, 18.1, '汐', '唯有亲手求证演算，', 'Only by checking the calculations myself'],
    [18.1, 20.14, '汐', '才能修好眼前这座城。', 'can I rebuild this city.'],
    [20.42, 21.97, '汐', '剩下的八块大陆，', 'As for the eight lands that remain,'],
    [21.97, 23.59, '汐', '我一步步走过去！', 'I will reach them one step at a time!'],
  ],
  finale: [
    [0.39, 2.78, '汐', '我明明只修好了眼前这座城，', 'I only rebuilt this one city.'],
    [3.0, 4.28, '汐', '对面八块大陆，', 'Across the other eight lands,'],
    [4.28, 5.69, '汐', '怎么全都亮灯了？', 'why are all the lights on?'],
    [6.35, 7.97, '岑舟', '你从不是孤身一人。', 'You were never alone.'],
    [8.25, 9.95, '岑舟', '其他平行世界里的你，', 'The other versions of you in parallel worlds'],
    [9.95, 11.45, '岑舟', '正修好各自的领域。', 'are restoring their own realms.'],
    [11.58, 12.92, '汐', '我究竟是谁？', 'Who am I, really?'],
    [13.19, 14.04, '岑舟', '不知道。', 'I do not know.'],
    [14.18, 15.45, '岑舟', '但一直走你的路，', 'But stay on your path.'],
    [15.45, 16.58, '岑舟', '总会有答案。', 'The answer will come.'],
    [26.05, 27.14, '汐', '迷雾散了。', 'The mist has lifted.'],
    [27.34, 28.68, '汐', '更辽阔的远海，', 'A wider sea beyond the horizon'],
    [28.86, 30.04, '汐', '正等我们落笔。', 'awaits our first stroke.'],
  ],
}

export function captionAt(film: keyof typeof filmCues, seconds: number) {
  return filmCues[film].find(([start, end]) => seconds >= start && seconds < end)
}
