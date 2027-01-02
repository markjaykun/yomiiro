import { expect, test } from 'vitest'
import { updateTasks } from '../src/review/task-preferences'

test('recents are opt-in, bounded, distinct and clearable', () => {
  const empty = updateTasks(undefined)
  expect(updateTasks(empty,{copied:'explain'})).toEqual(empty)
  let state = updateTasks(empty,{remember:true})
  for (const copied of ['1','2','3','4','2','custom']) state = updateTasks(state,{copied})
  expect(state.recent).toEqual(['2','4','3'])
  expect(updateTasks(state,{remember:false})).toEqual(empty)
})

test('moving, replacing and removing a pin never stores free-form input', () => {
  const one = updateTasks(undefined,{pin:'custom',slot:1})
  const two = updateTasks(one,{pin:'custom',slot:2})
  expect(two.pins).toEqual([null,'custom',null])
  const next = updateTasks(two,{pin:'explain',slot:2})
  expect(next.pins).toEqual([null,'explain',null])
  expect(updateTasks(next,{pin:'explain',slot:0})).toEqual(updateTasks(null))
  expect(() => updateTasks(one,{pin:'Personal text',slot:1})).toThrow()
  expect(() => updateTasks(one,{pin:'custom',slot:4})).toThrow()
  expect(updateTasks({...one,question:'Private'})).toEqual(updateTasks(null))
})
