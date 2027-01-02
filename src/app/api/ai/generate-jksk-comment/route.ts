import { NextRequest, NextResponse } from 'next/server'
import { requireStaffSession } from '@/lib/server/aiSession'
import { openaiChat } from '@/lib/server/openaiChat'
import { recordAiUsage, startAiRequest } from '@/lib/server/aiUsage'
import { pronounGuidance } from '@/lib/aiCommentPronouns'
import { ratingWords, ratingsLegend, ratingsToLeaveOut, requestedRatings, toneGuidance } from '@/lib/skillRatings'

const LEARNING_SKILL_LABELS: Record<string, string> = {
  E: 'Excellent',
  G: 'Good',
  S: 'Satisfactory',
  N: 'Needs Improvement',
}

export async function POST(request: NextRequest) {
  // Signed-in staff only: this spends the OpenAI key (lib/server/aiSession).
  const auth = await requireStaffSession(request)
  if (!auth.ok) return auth.response

  try {
    const body = await request.json()
    // Only a recorded gender counts; anything else is treated as not recorded.
    const gender = body.gender === 'male' || body.gender === 'female' ? body.gender : null
    const {
      studentName,
      domainName,
      skills,
      // The school's own ratings; `ratingScale` is what gradebooks from before the Grading page send.
      ratings,
      ratingScale,
      gradeLevel,
      documentType,
      learningSkills,
      term,
    } = body

    if (!studentName || !domainName || !skills || !Array.isArray(skills) || (!ratings && !ratingScale)) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }
    const scale = requestedRatings(ratings, ratingScale)
    if (!scale) {
      return NextResponse.json({ error: 'Unknown rating scale' }, { status: 400 })
    }

    const apiKey = process.env.OPENAI_API_KEY
    if (!apiKey) {
      return NextResponse.json(
        { error: 'OpenAI API key not configured' },
        { status: 500 }
      )
    }

    // Build skill ratings summary
    const skillSummary = skills
      .map((s: { name: string; rating: string; description?: string }) => {
        const label = ratingWords(scale, s.rating) || 'Not Assessed'
        const desc = s.description ? ` — ${s.description}` : ''
        return `  - ${s.name}${desc}: ${label}`
      })
      .join('\n')

    // Build learning skills context if available
    let learningSkillsContext = ''
    if (learningSkills && Array.isArray(learningSkills) && learningSkills.length > 0) {
      const lsSummary = learningSkills
        .filter((ls: { name: string; rating: string }) => ls.rating)
        .map((ls: { name: string; rating: string }) => {
          const label = LEARNING_SKILL_LABELS[ls.rating] || ls.rating
          return `  - ${ls.name}: ${label}`
        })
        .join('\n')

      if (lsSummary) {
        learningSkillsContext = `\nLearning Skills (for additional context about the student's overall behavior and habits):\n${lsSummary}\n`
      }
    }

    const gradeLevelLabel = gradeLevel === 'JK' ? 'Junior Kindergarten' : 'Senior Kindergarten'
    const docTypeLabel = documentType === 'progress_report' ? 'Progress Report' : 'Report Card'

    const prompt = `You are a helpful assistant writing ${docTypeLabel.toLowerCase()} comments for an early childhood educator. Generate a professional, warm, and developmentally appropriate comment for a kindergarten student.

Student Information:
- Name: ${studentName}
- Grade Level: ${gradeLevelLabel}
- Term: ${term || 'Current Term'}
- Document Type: ${docTypeLabel}
- Domain/Section: ${domainName}
- Rating Scale: ${ratingsLegend(scale)}

Skill Ratings for ${domainName}:
${skillSummary}
${learningSkillsContext}
Tone Guidance:
${toneGuidance(scale, skills.map((s: { rating: string }) => s.rating))}

Guidelines:
- Write in third person
${pronounGuidance(studentName, gender)}
- Keep the comment between 2-4 sentences
- Use warm, developmentally appropriate language suitable for early childhood education
- Reference specific skills and the child's progress naturally — do NOT list skills mechanically
- Do NOT include ${ratingsToLeaveOut(scale)} in the comment
- Focus on developmental milestones and growth rather than academic grades
- Be encouraging and highlight what the child CAN do before addressing areas for growth
- For progress reports, focus on trajectory and next steps
- For report cards, provide a summary of the term's development
- End on a positive or forward-looking note
- Write in a professional but warm tone suitable for parents to read

Generate only the comment text, no additional formatting or labels.`

    // Limits on the shared key (lib/server/aiUsage): refused here, before it is spent.
    const limited = await startAiRequest(auth.session, 'generate_jksk_comment')
    if (limited) return limited

    const response = await openaiChat(apiKey, {
      messages: [
        {
          role: 'system',
          content:
            'You are an experienced early childhood educator writing helpful, developmental progress comments for kindergarten students. Your comments are warm, specific, and focused on the whole child.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      maxTokens: 200,
      temperature: 0.7,
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      console.error('OpenAI API error:', errorData)
      return NextResponse.json(
        { error: 'Failed to generate comment' },
        { status: 500 }
      )
    }

    const data = await response.json()
    await recordAiUsage(auth.session, 'generate_jksk_comment', data.usage)
    const comment = data.choices?.[0]?.message?.content?.trim()

    if (!comment) {
      return NextResponse.json(
        { error: 'No comment generated' },
        { status: 500 }
      )
    }

    return NextResponse.json({ comment })
  } catch (error) {
    console.error('Error generating JK/SK comment:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
