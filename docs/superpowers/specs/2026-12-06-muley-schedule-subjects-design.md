# Muley: schedules, subject rankings, and understanding what people mean

Approved by the owner in chat on 2026-12-06 ("go ahead, fix everything … gym and physical education are synonymous, ai should know things like that").

## Why

An Al Haadi teacher's chat on Dec 6 went badly:
- She asked for her Monday schedule, and Muley only pointed her to the My Schedule page. She has 24 classes in the published timetable.
- She asked for the top subjects "except gym and art". Muley called the student ranking with subject "not Gym and Art", then ranked students subject by subject, starting with Physical Education.
- Both subject turns hit the 8-request cap one tool call at a time, and ended with "That took more steps than one request allows" and no answer.

A Dec 1 admin asked "who is the top student in grade 4 math". Muley listed classes, found Term 1 and Term 2 copies of Grade 4 Math, and asked which term instead of ranking.

## What changes (backend only: tools and prompt; the web and app already draw table cards)

1. **`get_schedule`** (staff). Reads the published timetable for:
   - the person (`/my-schedule`);
   - another teacher or a grade/class group (`/school-schedule`, which every staff member may read).

   It answers for one weekday (the next date it falls on, counting today) or for the coming school week. A closed day on the school calendar is said instead of the timetable. Breaks are listed for a group's day.
2. **`get_subject_averages`** (staff, analytics permission through the route). Gives each subject's average this term from Analytics' overview (`bySubject`, every student counted), highest first. For one grade it uses that grade's classes, weighted by how many students have a grade in each. `exclude` takes the school's subject names, and the result names which subjects were left out.
3. **Subject names in the prompt.** Each turn lists the school's subjects for the year in use. The static prompt tells Muley that people use everyday words ("gym", "PE", "maths", "socials") and that it must pass the school's own name. No alias table in code: the model maps the words.
4. **Rankings never need a class.** The prompt says ranking and comparing questions go straight to `get_top_students` / `get_subject_averages`. `list_classes` marks the class in the current term, and two same-named classes in different terms mean this term's unless a term is named.
5. **Several names are several people.** "except Jawad, Mahdi" is both students, not a choice between them.
6. **Answer within the limit.**
   - Independent lookups go in one step (parallel tool calls are already on).
   - The last allowed model request is sent with `tool_choice: "none"`, so the turn ends in an answer built from what was found, never only in the limit error.

## Approaches considered

- **Synonym table in code** (gym → Physical Education): rejected. It only covers the words we think of, while the owner wants Muley to understand. Giving the model the school's real subject names lets it map any wording.
- **More steps per turn** (raise the 8 cap): rejected on its own. It costs more and still fails silently. Batching plus a forced final answer fixes the cause.

## Not changed

- Who may see what stays the same. Every read goes through the person's own token and the routes' guards (analytics permission, requireStaff).
- No web or app UI change, so no OTA.
