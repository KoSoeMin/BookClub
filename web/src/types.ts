export type Profile = {
  id: string
  display_name: string
  avatar_url: string | null
  created_at: string
}

export type SessionRow = {
  id: string
  created_by: string
  title: string
  author: string
  created_at: string
}

export type SessionChapter = {
  id: string
  session_id: string
  position: number
  label: string
}

export type MessageRow = {
  id: string
  session_id: string
  user_id: string
  body: string
  created_at: string
  profiles?: Pick<Profile, 'display_name'> | null
}

export type MessageReactionRow = {
  message_id: string
  user_id: string
  emoji: string
  created_at: string
}

export type ReadingProgressRow = {
  session_id: string
  user_id: string
  chapters_completed: number
  updated_at: string
}
