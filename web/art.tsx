import { Utensils } from 'lucide-react'

// The 4-by-4 sheet contains representative food photography, never restaurant data.
const subjects = [
  /dosa/i,
  /kadai paneer|paneer butter|chilli paneer/i,
  /chole bhature/i,
  /biryani|lemon rice/i,
  /noodles/i,
  /gulab jamun/i,
  /butter chicken|chettinad chicken/i,
  /idli/i,
  /vada pav|dabeli/i,
  /salad|sprouts chaat/i,
  /medu vada/i,
  /manchurian|kung pao/i,
  /paratha/i,
  /dal makhani/i,
  /prawn/i,
  /brownie/i,
]

export function FoodPhoto({ name, tile }: { name?: string; tile?: number }) {
  const index = tile ?? subjects.findIndex((subject) => subject.test(name ?? ''))
  if (index < 0)
    return (
      <span aria-hidden="true" className="photo fallback">
        <Utensils />
      </span>
    )
  return (
    <span className="photo" aria-hidden="true">
      <span
        style={{
          backgroundPosition:
            ((index % 4) * 100) / 3 + '% ' + (Math.floor(index / 4) * 100) / 3 + '%',
        }}
      />
    </span>
  )
}
