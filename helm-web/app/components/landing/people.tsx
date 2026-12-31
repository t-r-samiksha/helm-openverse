import s from "./landing.module.css";

const PEOPLE = { Priya: "#ffc845", Rahul: "#5fb4ff", Ananya: "#ff8a9f" };
export type Name = keyof typeof PEOPLE;

export function Person({ name }: { name: Name }) {
  return <span className={s.person}><i style={{ background: PEOPLE[name] }}>{name[0]}</i>{name}</span>;
}
