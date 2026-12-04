// Favorites are metadata on the existing scenario, never a new scenario copy.
export function setScenarioFavorite(value,id,favorite){
 if(typeof favorite!=='boolean')throw Error('Choose whether this scenario is a favorite.')
 const model=value||{}
 if(model.studioPlans?.some(plan=>plan.id===id))return {...model,studioPlans:model.studioPlans.map(plan=>plan.id===id?{...plan,assumptions:{...plan.assumptions,favorite}}:plan)}
 if(model.scenarios?.some(scenario=>scenario.id===id))return {...model,scenarios:model.scenarios.map(scenario=>scenario.id===id?{...scenario,favorite}:scenario)}
 throw Error('That scenario no longer exists. Refresh Scenario Modeling.')
}
export function visibleScenarioChoices(choices,favoritesOnly){
 return favoritesOnly?choices.filter(choice=>choice.favorite===true):choices
}
